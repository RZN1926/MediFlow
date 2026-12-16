"""Демо-данные. Запуск: python -m app.seed [--reset | --purge]

--reset пересоздаёт демо-данные, --purge только удаляет их. Реальные данные и запросы пациентов не затрагиваются.

ВСЕ записи помечены is_demo=True: аптеки вымышленные, наличие — не реальное.
Фронтенд обязан показывать плашку «Демонстрационные данные».
"""
import sys
from datetime import timedelta

from sqlalchemy import delete, or_, select

from app.database import SessionLocal, engine
from app.main import ensure_admin
from app.models import Base, Inventory, Medicine, Pharmacy, utcnow

NOTE = "Демонстрационные данные для хакатона. Не является реальной информацией о наличии."

MEDICINES = [
    ("Парацетамол", "Парацетамол", "Таблетки", "500 мг"),
    ("Нурофен", "Ибупрофен", "Таблетки", "200 мг"),
    ("Амоксициллин", "Амоксициллин", "Капсулы", "500 мг"),
    ("Метформин", "Метформин", "Таблетки", "850 мг"),
    ("Лозартан", "Лозартан", "Таблетки", "50 мг"),
    ("Омепразол", "Омепразол", "Капсулы", "20 мг"),
    ("Цетиризин", "Цетиризин", "Таблетки", "10 мг"),
    ("Амлодипин", "Амлодипин", "Таблетки", "5 мг"),
    ("Аторвастатин", "Аторвастатин", "Таблетки", "20 мг"),
    ("Лоратадин", "Лоратадин", "Сироп", "5 мг/5 мл"),
]

PHARMACIES = [
    ("Демо-аптека «Здоровье»", "Бишкек", "ул. Демонстрационная, 1", 42.8746, 74.5698),
    ("Демо-аптека «Айыл»", "Бишкек", "пр. Демонстрационный, 25", 42.8570, 74.6050),
    ("Демо-аптека «Ош-Центр»", "Ош", "ул. Тестовая, 10", 40.5283, 72.7985),
    ("Демо-аптека «Жалал-Абад»", "Джалал-Абадская область", "ул. Тестовая, 5", 40.9333, 72.9833),
    ("Демо-аптека «Ысык-Көл»", "Иссык-Кульская область", "ул. Тестовая, 7", 42.4907, 78.3936),
]

# (индекс лекарства, индекс аптеки, статус, количество, дней назад)
INVENTORY = [
    (0, 0, "in_stock", 120, 1),
    (0, 1, "in_stock", 40, 2),
    (0, 2, "out_of_stock", 0, 1),
    (1, 0, "in_stock", 15, 0),
    (1, 3, "on_request", None, 3),
    (2, 1, "in_stock", 60, 2),
    (2, 2, "in_stock", 10, 20),  # устарело -> unknown
    (3, 0, "out_of_stock", 0, 1),
    (3, 2, "on_request", None, 2),
    (4, 3, "in_stock", 30, 1),
    (5, 1, "in_stock", 25, 4),
    (6, 4, "in_stock", 18, 1),
    (7, 0, "on_request", None, 5),
    (8, 2, "out_of_stock", 0, 2),
]


def purge_demo(db) -> dict[str, int]:  # noqa: ANN001
    """Удаляет ТОЛЬКО демо-данные (is_demo) и наличие, связанное с ними. Реальные записи и запросы не трогает."""
    demo_meds = select(Medicine.id).where(Medicine.is_demo.is_(True))
    demo_pharms = select(Pharmacy.id).where(Pharmacy.is_demo.is_(True))
    inv = db.execute(
        delete(Inventory).where(or_(Inventory.medicine_id.in_(demo_meds), Inventory.pharmacy_id.in_(demo_pharms)))
    ).rowcount
    pharms = db.execute(delete(Pharmacy).where(Pharmacy.is_demo.is_(True))).rowcount
    meds = db.execute(delete(Medicine).where(Medicine.is_demo.is_(True))).rowcount
    db.commit()
    return {"medicines": meds, "pharmacies": pharms, "inventory": inv}


def run(reset: bool = False, purge: bool = False) -> None:
    Base.metadata.create_all(bind=engine)
    ensure_admin()
    if purge:
        with SessionLocal() as db:
            print("Удалено демо-данных:", purge_demo(db))
        return
    with SessionLocal() as db:
        if reset:
            purge_demo(db)
        elif db.query(Medicine).filter(Medicine.is_demo.is_(True)).first():
            print("Демо-данные уже есть. Используйте --reset, чтобы пересоздать.")
            return

        meds = [
            Medicine(name=n, active_ingredient=a, dosage_form=f, strength=s, description=NOTE, is_demo=True)
            for n, a, f, s in MEDICINES
        ]
        pharms = [
            Pharmacy(name=n, region=r, address=a, latitude=lat, longitude=lon, verified=False, is_demo=True)
            for n, r, a, lat, lon in PHARMACIES
        ]
        db.add_all(meds + pharms)
        db.flush()
        now = utcnow()
        for mi, pi, status, qty, days in INVENTORY:
            db.add(
                Inventory(
                    medicine_id=meds[mi].id,
                    pharmacy_id=pharms[pi].id,
                    availability_status=status,
                    quantity=qty,
                    last_verified_at=now - timedelta(days=days),
                    source="демо-данные",
                )
            )
        db.commit()
        print(f"Создано: {len(meds)} лекарств, {len(pharms)} аптек, {len(INVENTORY)} записей наличия (все is_demo=true).")


if __name__ == "__main__":
    run(reset="--reset" in sys.argv, purge="--purge" in sys.argv)
