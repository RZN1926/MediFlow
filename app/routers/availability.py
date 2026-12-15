from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Inventory, Medicine
from app.schemas import AvailabilityOut
from app.services import inventory_to_out

router = APIRouter(prefix="/api/availability", tags=["Наличие"])


@router.get("", response_model=list[AvailabilityOut], summary="Наличие выбранного препарата по аптекам")
def get_availability(medicine_id: int = Query(ge=1), db: Session = Depends(get_db)):
    if db.get(Medicine, medicine_id) is None:
        raise HTTPException(404, "Препарат не найден")
    rows = db.scalars(
        select(Inventory).where(Inventory.medicine_id == medicine_id).options(selectinload(Inventory.pharmacy))
    ).all()
    stale_days = get_settings().availability_stale_days
    items = [inventory_to_out(r, stale_days) for r in rows]
    # сначала подтверждённое наличие, затем остальное; внутри — свежие выше
    order = {"in_stock": 0, "on_request": 1, "out_of_stock": 2, "unknown": 3}
    items.sort(key=lambda i: (order[i.effective_status.value], -i.last_verified_at.timestamp()))
    return items
