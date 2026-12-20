from datetime import datetime, timedelta, timezone

from app.enums import AvailabilityStatus
from app.models import Inventory, Medicine
from app.schemas import AvailabilityOut, MedicineOut, PharmacyOut


def is_stale(last_verified_at: datetime | None, stale_days: int, now: datetime | None = None) -> bool:
    if last_verified_at is None:
        return True
    now = now or datetime.now(timezone.utc)
    return now - last_verified_at > timedelta(days=stale_days)


def effective_status(stored: str, last_verified_at: datetime | None, stale_days: int) -> tuple[AvailabilityStatus, bool]:
    """Устаревшая запись никогда не считается «в наличии» — отдаём unknown."""
    stale = is_stale(last_verified_at, stale_days)
    return (AvailabilityStatus.unknown if stale else AvailabilityStatus(stored)), stale


def inventory_to_out(inv: Inventory, stale_days: int) -> AvailabilityOut:
    eff, stale = effective_status(inv.availability_status, inv.last_verified_at, stale_days)
    return AvailabilityOut(
        id=inv.id,
        medicine_id=inv.medicine_id,
        pharmacy=PharmacyOut.model_validate(inv.pharmacy),
        quantity=inv.quantity,
        availability_status=AvailabilityStatus(inv.availability_status),
        effective_status=eff,
        is_stale=stale,
        last_verified_at=inv.last_verified_at,
        source=inv.source,
    )


_PRIORITY = [AvailabilityStatus.in_stock, AvailabilityStatus.on_request, AvailabilityStatus.out_of_stock]


def medicine_to_out(med: Medicine, stale_days: int, region: str | None = None) -> MedicineOut:
    """Сводный статус препарата по всем аптекам (только свежие записи).

    Если задан region — учитываются только аптеки этого региона.
    """
    out = MedicineOut.model_validate(med)
    inventory = med.inventory
    if region:
        key = region.strip().lower()
        inventory = [i for i in inventory if i.pharmacy.region.strip().lower() == key]
    fresh = [
        AvailabilityStatus(i.availability_status)
        for i in inventory
        if not is_stale(i.last_verified_at, stale_days)
    ]
    out.availability_status = next((s for s in _PRIORITY if s in fresh), AvailabilityStatus.unknown)
    out.pharmacies_in_stock = sum(1 for s in fresh if s == AvailabilityStatus.in_stock)
    verified = [i.last_verified_at for i in inventory if i.last_verified_at]
    out.last_verified_at = max(verified) if verified else None
    return out
