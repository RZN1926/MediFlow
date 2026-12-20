from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Inventory, Medicine, Pharmacy
from app.schemas import MedicineOut, Page
from app.services import medicine_to_out

router = APIRouter(prefix="/api/medicines", tags=["Лекарства"])


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _search_filter(q: str):
    pattern = f"%{_escape_like(q.strip().lower())}%"
    return or_(
        func.lower(Medicine.name).like(pattern, escape="\\"),
        func.lower(Medicine.active_ingredient).like(pattern, escape="\\"),
    )


def _region_filter(region: str):
    """Препараты, по которым есть записи о наличии в аптеках региона."""
    return (
        select(Inventory.id)
        .join(Pharmacy, Inventory.pharmacy_id == Pharmacy.id)
        .where(Inventory.medicine_id == Medicine.id, func.lower(Pharmacy.region) == region.strip().lower())
        .exists()
    )


def _ordering(q: str | None):
    if not q:
        return (Medicine.name, Medicine.id)
    prefix = f"{_escape_like(q.strip().lower())}%"
    # сначала те, у кого название начинается с запроса
    starts = case((func.lower(Medicine.name).like(prefix, escape="\\"), 0), else_=1)
    return (starts, Medicine.name, Medicine.id)


@router.get("", response_model=Page[MedicineOut], summary="Каталог лекарств (поиск + пагинация)")
def list_medicines(
    q: str | None = Query(default=None, max_length=100, description="Название или действующее вещество"),
    dosage_form: str | None = Query(default=None, max_length=100, description="Точное совпадение формы выпуска"),
    region: str | None = Query(
        default=None,
        max_length=100,
        description="Регион аптеки: только препараты с записями о наличии в этом регионе; статус считается по нему же",
    ),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(Medicine)
    if q and q.strip():
        stmt = stmt.where(_search_filter(q))
    else:
        q = None
    if dosage_form:
        stmt = stmt.where(func.lower(Medicine.dosage_form) == dosage_form.strip().lower())
    region = region.strip() if region and region.strip() else None
    if region:
        stmt = stmt.where(_region_filter(region))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.options(selectinload(Medicine.inventory).selectinload(Inventory.pharmacy))
        .order_by(*_ordering(q))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    stale_days = get_settings().availability_stale_days
    return Page(items=[medicine_to_out(m, stale_days, region) for m in rows], total=total, page=page, page_size=page_size)


@router.get("/forms", response_model=list[str], summary="Формы выпуска для фильтра каталога")
def list_dosage_forms(db: Session = Depends(get_db)):
    """Уникальные формы выпуска без учёта регистра (фильтр каталога сравнивает их так же)."""
    seen: dict[str, str] = {}
    forms = select(Medicine.dosage_form).where(Medicine.dosage_form.is_not(None)).distinct().order_by(Medicine.dosage_form)
    for form in db.scalars(forms):
        clean = form.strip()
        if clean:
            seen.setdefault(clean.lower(), clean)
    return sorted(seen.values(), key=lambda f: f.lower())


# ВАЖНО: /search объявлен до /{medicine_id} и /forms
@router.get("/search", response_model=list[MedicineOut], summary="Поиск по названию или действующему веществу")
def search_medicines(
    q: str = Query(min_length=1, max_length=100),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    if not q.strip():
        return []
    rows = db.scalars(
        select(Medicine)
        .where(_search_filter(q))
        .options(selectinload(Medicine.inventory))
        .order_by(*_ordering(q))
        .limit(limit)
    ).all()
    stale_days = get_settings().availability_stale_days
    return [medicine_to_out(m, stale_days) for m in rows]


@router.get("/{medicine_id}", response_model=MedicineOut, summary="Карточка лекарства")
def get_medicine(medicine_id: int, db: Session = Depends(get_db)):
    med = db.scalar(select(Medicine).where(Medicine.id == medicine_id).options(selectinload(Medicine.inventory)))
    if med is None:
        raise HTTPException(404, "Препарат не найден")
    return medicine_to_out(med, get_settings().availability_stale_days)
