"""Инструменты, которые ассистент может вызывать. Читают только публичные данные каталога и наличия."""
import json

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.models import Inventory, Medicine
from app.routers.medicines import _ordering, _search_filter
from app.services import inventory_to_out, medicine_to_out

SEARCH_LIMIT = 6
AVAILABILITY_LIMIT = 12

TOOLS = [
    {
        "name": "search_medicines",
        "description": (
            "Поиск лекарств в каталоге сервиса по названию или действующему веществу. "
            f"Возвращает до {SEARCH_LIMIT} препаратов с id и данными карточки."
        ),
        "parameters": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Название или действующее вещество, до 100 символов"}},
            "required": ["query"],
        },
    },
    {
        "name": "get_availability",
        "description": (
            "Наличие препарата по аптекам: аптека, адрес, телефон, статус, дата проверки и источник. "
            "Нужен id препарата из search_medicines."
        ),
        "parameters": {
            "type": "object",
            "properties": {"medicine_id": {"type": "integer", "description": "id препарата"}},
            "required": ["medicine_id"],
        },
    },
]


def _dump(obj: dict) -> str:
    return json.dumps(obj, ensure_ascii=False, default=str)


def _search(args: dict, db: Session) -> tuple[str, list[tuple[int, str]]]:
    q = str(args.get("query") or "").strip()[:100]
    if not q:
        return _dump({"error": "Пустой запрос"}), []
    rows = db.scalars(
        select(Medicine)
        .where(_search_filter(q))
        .options(selectinload(Medicine.inventory))
        .order_by(*_ordering(q))
        .limit(SEARCH_LIMIT)
    ).all()
    if not rows:
        return _dump({"found": 0, "note": "В каталоге ничего не найдено. Можно уточнить написание или действующее вещество."}), []
    stale_days = get_settings().availability_stale_days
    items = []
    for m in rows:
        out = medicine_to_out(m, stale_days)
        items.append(
            {
                "id": m.id,
                "name": m.name,
                "active_ingredient": m.active_ingredient,
                "dosage_form": m.dosage_form,
                "strength": m.strength,
                "manufacturer": m.manufacturer,
                "registration_number": m.registration_number,
                "registration_status": m.registration_status,
                "description": m.description,
                "availability_summary": out.availability_status.value,
                "pharmacies_in_stock": out.pharmacies_in_stock,
                "is_demo": m.is_demo,
            }
        )
    return _dump({"found": len(items), "medicines": items}), [(m.id, m.name) for m in rows]


def _availability(args: dict, db: Session) -> tuple[str, list[tuple[int, str]]]:
    try:
        medicine_id = int(args.get("medicine_id"))
    except (TypeError, ValueError):
        return _dump({"error": "Нужен целочисленный medicine_id"}), []
    med = db.get(Medicine, medicine_id)
    if med is None:
        return _dump({"error": "Препарат не найден"}), []
    stale_days = get_settings().availability_stale_days
    rows = db.scalars(
        select(Inventory).where(Inventory.medicine_id == medicine_id).options(selectinload(Inventory.pharmacy))
    ).all()
    items = [inventory_to_out(r, stale_days) for r in rows]
    order = {"in_stock": 0, "on_request": 1, "out_of_stock": 2, "unknown": 3}
    items.sort(key=lambda i: (order[i.effective_status.value], -i.last_verified_at.timestamp()))
    shown = [
        {
            "pharmacy": i.pharmacy.name,
            "region": i.pharmacy.region,
            "address": i.pharmacy.address,
            "phone": i.pharmacy.phone,
            "status": i.effective_status.value,
            "is_stale": i.is_stale,
            "quantity": i.quantity,
            "checked": i.last_verified_at.date().isoformat(),
            "source": i.source,
            "pharmacy_is_demo": i.pharmacy.is_demo,
        }
        for i in items[:AVAILABILITY_LIMIT]
    ]
    result = {
        "medicine": {"id": med.id, "name": med.name, "is_demo": med.is_demo},
        "total_pharmacies": len(items),
        "shown": len(shown),
        "pharmacies": shown,
    }
    if not items:
        result["note"] = "Для этого препарата нет записей о наличии ни в одной аптеке."
    return _dump(result), [(med.id, med.name)]


def execute_tool(name: str, arguments: dict, db: Session) -> tuple[str, list[tuple[int, str]]]:
    """Возвращает (JSON-строка для модели, [(id, название)] препаратов для ссылок в ответе)."""
    if name == "search_medicines":
        return _search(arguments, db)
    if name == "get_availability":
        return _availability(arguments, db)
    return _dump({"error": f"Неизвестный инструмент: {name}"}), []
