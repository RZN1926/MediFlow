from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Pharmacy
from app.schemas import PharmacyOut

router = APIRouter(prefix="/api/pharmacies", tags=["Аптеки"])


@router.get("", response_model=list[PharmacyOut], summary="Список аптек")
def list_pharmacies(
    region: str | None = Query(default=None, max_length=100),
    verified: bool | None = Query(default=None, description="Только проверенные / только непроверенные"),
    with_coordinates: bool = Query(default=False, description="Только аптеки с координатами (для карты)"),
    db: Session = Depends(get_db),
):
    stmt = select(Pharmacy)
    if region:
        stmt = stmt.where(func.lower(Pharmacy.region) == region.strip().lower())
    if verified is not None:
        stmt = stmt.where(Pharmacy.verified == verified)
    if with_coordinates:
        stmt = stmt.where(Pharmacy.latitude.is_not(None), Pharmacy.longitude.is_not(None))
    return db.scalars(stmt.order_by(Pharmacy.region, Pharmacy.name).limit(500)).all()
