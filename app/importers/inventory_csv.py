"""Импорт аптек и наличия из CSV.

Запуск (из контейнера):
    python -m app.importers.inventory_csv pharmacies  data/pharmacies.csv  --dry-run
    python -m app.importers.inventory_csv availability data/availability.csv --dry-run --report report.csv
Без --dry-run данные записываются. Те же функции вызывает админ-API (POST /api/admin/import/...).

Файл: UTF-8 (с BOM или без), разделитель «,» или «;» (определяется по заголовку — так сохраняет Excel).

pharmacies.csv — колонки: name, region, address, phone, latitude, longitude, verified
    Ключ upsert: название + адрес. Регион — из списка /api/regions.

availability.csv — колонки:
    pharmacy        название аптеки (как в pharmacies.csv)
    address         необязательно: нужно, если у сети несколько аптек с одним названием
    medicine_id | registration_number | medicine   — чем указать препарат (достаточно одного;
                    приоритет в таком порядке; medicine сверяется с названием, затем с МНН)
    dosage_form     необязательно: уточняет выбор («таблетки» подойдёт к «таблетки, покрытые…»)
    status          in_stock | out_of_stock | on_request | unknown  (или: есть / нет / под заказ)
    quantity        необязательно, целое
    checked_at      необязательно: 2026-12-15, 15.12.2026 или ISO-время; по умолчанию — сейчас
    source          ОБЯЗАТЕЛЬНО: как подтверждено («звонок», «визит», «фид аптеки»)

Строки с ошибками не записываются; остальные записываются. Неоднозначные препараты
(несколько записей реестра с одним названием) попадают в отчёт со списком кандидатов —
подставьте нужный medicine_id или registration_number и загрузите файл ещё раз.
Повторная загрузка безопасна: запись наличия (препарат + аптека) обновляется, а не дублируется.
"""
import argparse
import csv
import io
import sys
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.enums import AvailabilityStatus
from app.models import Inventory, Medicine, Pharmacy, utcnow
from app.schemas import PharmacyCreate

MAX_CANDIDATES = 5

_ALIASES = {
    "название": "name", "аптека": "pharmacy", "регион": "region", "адрес": "address",
    "телефон": "phone", "широта": "latitude", "долгота": "longitude", "проверена": "verified",
    "препарат": "medicine", "лекарство": "medicine", "форма": "dosage_form",
    "статус": "status", "количество": "quantity", "дата": "checked_at", "источник": "source",
    "ру": "registration_number",
}

_STATUS_ALIASES = {
    "есть": "in_stock", "в наличии": "in_stock",
    "нет": "out_of_stock", "нет в наличии": "out_of_stock",
    "под заказ": "on_request", "уточнить": "on_request",
    "неизвестно": "unknown",
}
_TRUE = {"1", "true", "yes", "да", "y", "+"}
_FALSE = {"", "0", "false", "no", "нет", "n", "-"}


def _norm(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


@dataclass
class RowResult:
    line: int
    status: str  # created | updated | error
    message: str = ""
    candidates: list[str] = field(default_factory=list)


@dataclass
class Report:
    rows: list[RowResult] = field(default_factory=list)

    def add(self, line: int, status: str, message: str = "", candidates: list[str] | None = None) -> None:
        self.rows.append(RowResult(line, status, message, candidates or []))

    @property
    def counts(self) -> dict[str, int]:
        c = {"created": 0, "updated": 0, "errors": 0}
        for r in self.rows:
            c["errors" if r.status == "error" else r.status] += 1
        return c

    def as_dict(self) -> dict:
        return {
            **self.counts,
            "rows": [
                {"line": r.line, "status": r.status, "message": r.message, "candidates": r.candidates}
                for r in self.rows
                if r.status == "error" or r.candidates
            ],
        }

    def to_csv(self) -> str:
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["line", "status", "message", "candidates"])
        for r in self.rows:
            w.writerow([r.line, r.status, r.message, " || ".join(r.candidates)])
        return buf.getvalue()


# ---------- разбор CSV ----------
def read_rows(text: str) -> list[tuple[int, dict[str, str]]]:
    """[(номер строки в файле, {колонка: значение})]. Пустые строки пропускаются."""
    text = text.lstrip("﻿")
    header = text.split("\n", 1)[0]
    delimiter = ";" if header.count(";") > header.count(",") else ","
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    try:
        raw_header = next(reader)
    except StopIteration:
        return []
    columns = []
    for h in raw_header:
        key = _norm(h).replace(" ", "_")
        columns.append(_ALIASES.get(_norm(h), key))
    rows = []
    for line, values in enumerate(reader, start=2):
        if not any(v.strip() for v in values):
            continue
        rows.append((line, {c: (v or "").strip() for c, v in zip(columns, values)}))
    return rows


def _check_columns(rows: list[tuple[int, dict]], required: set[str]) -> str | None:
    if not rows:
        return "Файл пустой или в нём только заголовок"
    missing = required - set(rows[0][1])
    return f"Нет обязательных колонок: {', '.join(sorted(missing))}" if missing else None


# ---------- аптеки ----------
def import_pharmacies(db: Session, text: str, *, dry_run: bool = False) -> Report:
    from app.main import REGIONS  # лениво: избегаем циклического импорта

    regions = {_norm(r): r for r in REGIONS}
    report = Report()
    rows = read_rows(text)
    problem = _check_columns(rows, {"name", "region", "address"})
    if problem:
        report.add(1, "error", problem)
        return report

    existing = {
        (_norm(p.name), _norm(p.address)): p
        for p in db.scalars(select(Pharmacy).where(Pharmacy.is_demo.is_(False)))
    }
    for line, row in rows:
        region = regions.get(_norm(row.get("region")))
        if region is None:
            report.add(line, "error", f"Регион «{row.get('region')}» не из списка: {', '.join(REGIONS)}")
            continue
        verified_raw = _norm(row.get("verified"))
        if verified_raw not in _TRUE | _FALSE:
            report.add(line, "error", f"verified: «{row.get('verified')}» — ожидается да/нет")
            continue
        try:
            data = PharmacyCreate(
                name=row.get("name", ""),
                region=region,
                address=row.get("address", ""),
                phone=row.get("phone") or None,
                latitude=row.get("latitude") or None,
                longitude=row.get("longitude") or None,
                verified=verified_raw in _TRUE,
            )
        except ValidationError as exc:
            report.add(line, "error", "; ".join(e["msg"] for e in exc.errors()))
            continue
        key = (_norm(data.name), _norm(data.address))
        pharmacy = existing.get(key)
        if pharmacy is None:
            pharmacy = Pharmacy(**data.model_dump())
            db.add(pharmacy)
            existing[key] = pharmacy
            report.add(line, "created")
        else:
            for k, v in data.model_dump().items():
                setattr(pharmacy, k, v)
            report.add(line, "updated")
    _finish(db, dry_run)
    return report


# ---------- наличие ----------
class _MedicineIndex:
    def __init__(self, db: Session):
        self.by_id: dict[int, Medicine] = {}
        self.by_ru: dict[str, list[Medicine]] = {}
        self.by_name: dict[str, list[Medicine]] = {}
        self.by_inn: dict[str, list[Medicine]] = {}
        for m in db.scalars(select(Medicine).where(Medicine.is_demo.is_(False))):
            self.by_id[m.id] = m
            if m.registration_number:
                self.by_ru.setdefault(_norm(m.registration_number), []).append(m)
            self.by_name.setdefault(_norm(m.name), []).append(m)
            if m.active_ingredient:
                self.by_inn.setdefault(_norm(m.active_ingredient), []).append(m)

    def resolve(self, row: dict[str, str]) -> tuple[Medicine | None, str, list[Medicine]]:
        """(препарат | None, сообщение об ошибке, кандидаты)."""
        if row.get("medicine_id"):
            try:
                med = self.by_id.get(int(row["medicine_id"]))
            except ValueError:
                return None, f"medicine_id «{row['medicine_id']}» — не число", []
            return (med, "", []) if med else (None, f"Препарат с id {row['medicine_id']} не найден", [])
        if row.get("registration_number"):
            found = self.by_ru.get(_norm(row["registration_number"]), [])
            what = f"номер РУ «{row['registration_number']}»"
        elif row.get("medicine"):
            key = _norm(row["medicine"])
            found = self.by_name.get(key) or self.by_inn.get(key, [])
            what = f"препарат «{row['medicine']}»"
        else:
            return None, "Не указан препарат (medicine_id, registration_number или medicine)", []
        form = _norm(row.get("dosage_form"))
        if form:
            found = [m for m in found if form in _norm(m.dosage_form)]
        if not found:
            return None, f"Не найден в каталоге: {what}", []
        if len(found) > 1:
            return None, f"Неоднозначно: {what} — {len(found)} записей. Укажите medicine_id", found
        return found[0], "", []


def _describe(m: Medicine) -> str:
    return f"id={m.id} {m.name} | {m.dosage_form or '—'} | {m.manufacturer or '—'} | {m.registration_number or '—'}"


def _parse_date(value: str) -> datetime:
    value = value.strip()
    for fmt in ("%d.%m.%Y", "%d.%m.%Y %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    dt = datetime.fromisoformat(value)  # ValueError — наверх
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def import_availability(db: Session, text: str, *, dry_run: bool = False, user_id: int | None = None) -> Report:
    report = Report()
    rows = read_rows(text)
    problem = _check_columns(rows, {"pharmacy", "status", "source"})
    if problem:
        report.add(1, "error", problem)
        return report

    medicines = _MedicineIndex(db)
    pharmacies: dict[str, list[Pharmacy]] = {}
    for p in db.scalars(select(Pharmacy).where(Pharmacy.is_demo.is_(False))):
        pharmacies.setdefault(_norm(p.name), []).append(p)
    pending: dict[tuple[int, int], Inventory] = {}
    now = utcnow()

    for line, row in rows:
        # аптека
        found = pharmacies.get(_norm(row.get("pharmacy")), [])
        if row.get("address"):
            found = [p for p in found if _norm(row["address"]) in _norm(p.address)]
        if not found:
            report.add(line, "error", f"Аптека «{row.get('pharmacy')}» не найдена — сначала загрузите pharmacies.csv")
            continue
        if len(found) > 1:
            report.add(line, "error", "Неоднозначная аптека — добавьте колонку address",
                       [f"{p.name} | {p.address}" for p in found[:MAX_CANDIDATES]])
            continue
        pharmacy = found[0]

        # препарат
        med, err, candidates = medicines.resolve(row)
        if med is None:
            report.add(line, "error", err, [_describe(m) for m in candidates[:MAX_CANDIDATES]])
            continue

        # статус, количество, дата, источник
        status_raw = _norm(row.get("status"))
        status_raw = _STATUS_ALIASES.get(status_raw, status_raw)
        try:
            status = AvailabilityStatus(status_raw)
        except ValueError:
            report.add(line, "error", f"Неизвестный статус «{row.get('status')}»")
            continue
        quantity = None
        if row.get("quantity"):
            try:
                quantity = int(row["quantity"])
                if not 0 <= quantity <= 1_000_000:
                    raise ValueError
            except ValueError:
                report.add(line, "error", f"quantity «{row['quantity']}» — нужно целое от 0")
                continue
        if status == AvailabilityStatus.in_stock and quantity == 0:
            report.add(line, "error", "Статус in_stock несовместим с quantity = 0")
            continue
        checked = now
        if row.get("checked_at"):
            try:
                checked = _parse_date(row["checked_at"])
            except ValueError:
                report.add(line, "error", f"Не удалось разобрать дату «{row['checked_at']}»")
                continue
            if checked > now + timedelta(minutes=5):
                report.add(line, "error", "Дата подтверждения в будущем")
                continue
        source = row.get("source", "")
        if not source:
            report.add(line, "error", "Не указан source — как подтверждено наличие (звонок, визит, фид)")
            continue

        key = (med.id, pharmacy.id)
        inv = pending.get(key) or db.scalar(
            select(Inventory).where(Inventory.medicine_id == med.id, Inventory.pharmacy_id == pharmacy.id)
        )
        if inv is None:
            inv = Inventory(medicine_id=med.id, pharmacy_id=pharmacy.id)
            db.add(inv)
            report.add(line, "created")
        else:
            report.add(line, "updated")
        pending[key] = inv
        inv.availability_status = status.value
        inv.quantity = quantity
        inv.last_verified_at = checked
        inv.source = source[:200]
        inv.updated_by = user_id
    _finish(db, dry_run)
    return report


def _finish(db: Session, dry_run: bool) -> None:
    if dry_run:
        db.rollback()
    else:
        db.commit()


# ---------- CLI ----------
def _print(report: Report) -> None:
    for r in report.rows:
        if r.status == "error":
            print(f"  строка {r.line}: {r.message}")
            for c in r.candidates:
                print(f"      · {c}")
    print(f"Итог: {report.counts}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Импорт аптек и наличия из CSV")
    ap.add_argument("kind", choices=["pharmacies", "availability"])
    ap.add_argument("file")
    ap.add_argument("--dry-run", action="store_true", help="Проверить файл, в базу не писать")
    ap.add_argument("--report", help="Сохранить полный отчёт в CSV")
    args = ap.parse_args(argv)

    from app.database import SessionLocal, engine
    from app.models import Base

    Base.metadata.create_all(bind=engine)
    with open(args.file, encoding="utf-8-sig") as fh:
        text = fh.read()
    with SessionLocal() as db:
        run = import_pharmacies if args.kind == "pharmacies" else import_availability
        report = run(db, text, dry_run=args.dry_run)
    _print(report)
    if args.report:
        with open(args.report, "w", encoding="utf-8-sig", newline="") as fh:
            fh.write(report.to_csv())
        print(f"Отчёт: {args.report}")
    if args.dry_run:
        print("Dry-run: в базу ничего не записано.")
    return 1 if report.counts["errors"] and not (report.counts["created"] + report.counts["updated"]) else 0


if __name__ == "__main__":
    sys.exit(main())
