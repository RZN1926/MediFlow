"""Импорт каталога из государственного реестра лекарственных средств (ndb.med.kg).

Запуск (из контейнера):
    docker compose exec api python -m app.importers.ndb --limit 200 --dry-run   # проба
    docker compose exec api python -m app.importers.ndb                         # полный импорт

Особенности:
- Реестр отдаёт: торговое название, МНН, форму, производителя, номер РУ, статус.
  Дозировки в реестре НЕТ — strength остаётся пустым.
- Импорт идемпотентен: повторный запуск обновляет записи, а не создаёт дубли.
- Статус из реестра сохраняется как есть (в registration_status), записи не отбрасываются.
- Одинаковые строки (разные medicineObjectId при тех же название/МНН/форма/производитель/РУ)
  сворачиваются в одну запись.
- Запросы идут по одному с паузой, чтобы не нагружать государственный сервер.
"""
import argparse
import hashlib
import sys
import time
from collections import Counter
from collections.abc import Callable, Iterator

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Medicine, utcnow

API_URL = "https://ndb.med.kg/api/drug/getregistrydrugeditlistpaged"
SOURCE_URL = "https://ndb.med.kg/pages/registry/registrymedicinelist"
HEADERS = {
    "User-Agent": "MedicineAccessHackathon/1.0 (educational project; contact: team)",
    "Accept": "application/json",
    "Content-Type": "application/json",
}

Fetcher = Callable[[int, int], dict]  # (skip, take) -> actionResult


def _clean(value) -> str | None:  # noqa: ANN001
    if value is None:
        return None
    text = " ".join(str(value).split())
    return text or None


def registry_key(brand: str, inn: str | None, form: str | None, manufacturer: str | None, number: str | None) -> str:
    raw = "|".join((x or "").lower() for x in (brand, inn, form, manufacturer, number))
    return hashlib.sha1(raw.encode()).hexdigest()


def normalize(row: dict) -> dict | None:
    """Приводит строку реестра к полям модели. None — если строку брать не нужно."""
    brand = _clean(row.get("brandName"))
    if not brand:
        return None
    status = _clean(row.get("status"))
    inn = _clean(row.get("inn"))
    form = _clean(row.get("drugForm"))
    manufacturer = _clean(row.get("manufacturerCompany"))
    number = _clean(row.get("licenseNumber"))
    return {
        "key": registry_key(brand, inn, form, manufacturer, number),
        "name": brand[:200],
        "active_ingredient": inn[:200] if inn else None,
        "dosage_form": form[:100] if form else None,
        "manufacturer": manufacturer[:300] if manufacturer else None,
        "registration_number": number[:100] if number else None,
        "status": status,
    }


def import_rows(db: Session, rows: list[dict]) -> dict:
    """Upsert пачки строк реестра. Возвращает счётчики."""
    stats = {"created": 0, "updated": 0, "duplicates": 0, "invalid": 0}
    items: dict[str, dict] = {}
    for raw in rows:
        n = normalize(raw)
        if n is None:
            stats["invalid"] += 1
        elif n["key"] in items:
            stats["duplicates"] += 1
        else:
            items[n["key"]] = n

    existing = {
        m.registry_key: m
        for m in db.scalars(select(Medicine).where(Medicine.registry_key.in_(list(items))))
    } if items else {}

    note = f"Государственный реестр лекарственных средств КР ({SOURCE_URL}), загружено {utcnow():%Y-%m-%d}"
    for key, n in items.items():
        med = existing.get(key)
        if med is None:
            med = Medicine(registry_key=key, is_demo=False)
            db.add(med)
            stats["created"] += 1
        else:
            stats["updated"] += 1
        med.name = n["name"]
        med.active_ingredient = n["active_ingredient"]
        med.dosage_form = n["dosage_form"]
        med.manufacturer = n["manufacturer"]
        med.registration_number = n["registration_number"]
        med.registration_status = n["status"]  # источник — официальный реестр
        med.source_note = note
    db.commit()
    return stats


def http_fetcher(client: httpx.Client) -> Fetcher:
    def fetch(skip: int, take: int) -> dict:
        body = {
            "loadOptions": {
                "requireTotalCount": True,
                "searchOperation": "contains",
                "searchValue": None,
                "skip": skip,
                "take": take,
                "userData": {},
                "filter": [],
                "sort": None,
                "group": None,
            },
            "ownDrugsOnly": False,
        }
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                resp = client.post(API_URL, json=body)
                resp.raise_for_status()
                payload = resp.json()
                if payload.get("resultCode") != 0:
                    raise RuntimeError(f"resultCode={payload.get('resultCode')}: {payload.get('resultMessage')}")
                return payload["actionResult"]
            except (httpx.HTTPError, RuntimeError, ValueError, KeyError) as exc:
                last_error = exc
                time.sleep(2 * (attempt + 1))
        raise RuntimeError(f"Не удалось получить skip={skip}: {last_error}")

    return fetch


def iter_pages(fetch: Fetcher, page_size: int, limit: int | None, delay: float) -> Iterator[tuple[list[dict], int]]:
    skip, total = 0, None
    while True:
        take = page_size if limit is None else min(page_size, limit - skip)
        if take <= 0:
            return
        result = fetch(skip, take)
        data = result.get("data") or []
        total = result.get("totalCount", total)
        if not data:
            return
        yield data, total or 0
        skip += len(data)  # сервер мог отдать меньше, чем просили
        if total is not None and skip >= total:
            return
        time.sleep(delay)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Импорт каталога из реестра ndb.med.kg")
    ap.add_argument("--page-size", type=int, default=100)
    ap.add_argument("--limit", type=int, default=None, help="Максимум записей (для пробного запуска)")
    ap.add_argument("--delay", type=float, default=1.0, help="Пауза между запросами, сек")
    ap.add_argument("--dry-run", action="store_true", help="Только скачать и показать, в базу не писать")
    args = ap.parse_args(argv)

    from app.database import SessionLocal, engine
    from app.models import Base

    Base.metadata.create_all(bind=engine)
    totals = {"created": 0, "updated": 0, "duplicates": 0, "invalid": 0}
    statuses: Counter = Counter()
    seen = 0
    with httpx.Client(headers=HEADERS, timeout=30.0) as client, SessionLocal() as db:
        fetch = http_fetcher(client)
        try:
            for rows, total in iter_pages(fetch, args.page_size, args.limit, args.delay):
                seen += len(rows)
                for r in rows:
                    n = normalize(r)
                    if n:
                        statuses[n["status"]] += 1
                if args.dry_run:
                    if seen == len(rows):
                        for r in rows[:3]:
                            print("пример:", normalize(r))
                else:
                    for k, v in import_rows(db, rows).items():
                        totals[k] += v
                print(f"  {seen}/{total}", end="\r", flush=True)
        except KeyboardInterrupt:
            print("\nПрервано. Уже загруженное сохранено; повторный запуск продолжит без дублей.")
            return 130
        except RuntimeError as exc:
            print(f"\nОшибка: {exc}", file=sys.stderr)
            return 1
    print(f"\nСтатусы в реестре: {dict(statuses)}")
    print(f"Получено строк: {seen}. " + ("Dry-run, в базу не писали." if args.dry_run else f"Итог: {totals}"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
