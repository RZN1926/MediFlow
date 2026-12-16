from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.deps import require_admin
from app.enums import ApplicationStatus, RequestStatus
from app.importers import inventory_csv
from app.models import Inventory, Medicine, MedicineRequest, Pharmacy, StudentApplication, User, utcnow
from app.schemas import (
    ApplicationStatusUpdate,
    AvailabilityOut,
    AvailabilityUpsert,
    MedicineCreate,
    MedicineOut,
    MedicineUpdate,
    Page,
    PharmacyCreate,
    PharmacyOut,
    PharmacyUpdate,
    RequestAdminOut,
    RequestStatusUpdate,
    StudentApplicationOut,
)
from app.services import inventory_to_out, medicine_to_out

# Все маршруты раздела требуют роль admin
router = APIRouter(prefix="/api/admin", tags=["Админ"], dependencies=[Depends(require_admin)])


# ---------- Запросы пациентов ----------
@router.get("/requests", response_model=Page[RequestAdminOut], summary="Список запросов")
def list_requests(
    status: RequestStatus | None = None,
    region: str | None = Query(default=None, max_length=100),
    q: str | None = Query(default=None, max_length=100, description="Поиск по названию препарата или телефону"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(MedicineRequest)
    if status:
        stmt = stmt.where(MedicineRequest.status == status.value)
    if region:
        stmt = stmt.where(func.lower(MedicineRequest.region) == region.strip().lower())
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(func.lower(MedicineRequest.medicine_name).like(like), MedicineRequest.contact_phone.like(like))
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(MedicineRequest.created_at.desc(), MedicineRequest.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return Page(items=rows, total=total, page=page, page_size=page_size)


@router.patch("/requests/{request_id}", response_model=RequestAdminOut, summary="Изменить статус запроса")
def update_request_status(request_id: int, data: RequestStatusUpdate, db: Session = Depends(get_db)):
    req = db.get(MedicineRequest, request_id)
    if req is None:
        raise HTTPException(404, "Запрос не найден")
    req.status = data.status.value
    db.commit()
    db.refresh(req)
    return req


# ---------- Лекарства ----------
@router.post("/medicines", response_model=MedicineOut, status_code=201, summary="Добавить лекарство")
def create_medicine(data: MedicineCreate, db: Session = Depends(get_db)):
    med = Medicine(**data.model_dump())
    db.add(med)
    db.commit()
    db.refresh(med)
    return medicine_to_out(med, get_settings().availability_stale_days)


@router.patch("/medicines/{medicine_id}", response_model=MedicineOut, summary="Изменить лекарство")
def update_medicine(medicine_id: int, data: MedicineUpdate, db: Session = Depends(get_db)):
    med = db.scalar(select(Medicine).where(Medicine.id == medicine_id).options(selectinload(Medicine.inventory)))
    if med is None:
        raise HTTPException(404, "Препарат не найден")
    changes = data.model_dump(exclude_unset=True)
    if "name" in changes and not changes["name"]:
        raise HTTPException(422, "name не может быть пустым")
    for field, value in changes.items():
        setattr(med, field, value)
    if med.registration_status and not med.source_note:
        raise HTTPException(422, "registration_status можно указывать только вместе с source_note")
    db.commit()
    db.refresh(med)
    return medicine_to_out(med, get_settings().availability_stale_days)


# ---------- Аптеки ----------
@router.post("/pharmacies", response_model=PharmacyOut, status_code=201, summary="Добавить аптеку")
def create_pharmacy(data: PharmacyCreate, db: Session = Depends(get_db)):
    pharmacy = Pharmacy(**data.model_dump())
    db.add(pharmacy)
    db.commit()
    db.refresh(pharmacy)
    return pharmacy


@router.patch("/pharmacies/{pharmacy_id}", response_model=PharmacyOut, summary="Изменить аптеку")
def update_pharmacy(pharmacy_id: int, data: PharmacyUpdate, db: Session = Depends(get_db)):
    pharmacy = db.get(Pharmacy, pharmacy_id)
    if pharmacy is None:
        raise HTTPException(404, "Аптека не найдена")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(pharmacy, field, value)
    if (pharmacy.latitude is None) != (pharmacy.longitude is None):
        raise HTTPException(422, "latitude и longitude нужно указывать вместе")
    db.commit()
    db.refresh(pharmacy)
    return pharmacy


# ---------- Наличие ----------
@router.post(
    "/availability",
    response_model=AvailabilityOut,
    status_code=201,
    summary="Создать или обновить запись наличия (201 — создана, 200 — обновлена)",
)
def upsert_availability(
    data: AvailabilityUpsert,
    response: Response,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if db.get(Medicine, data.medicine_id) is None:
        raise HTTPException(404, "Препарат не найден")
    if db.get(Pharmacy, data.pharmacy_id) is None:
        raise HTTPException(404, "Аптека не найдена")

    inv = db.scalar(
        select(Inventory).where(
            Inventory.medicine_id == data.medicine_id, Inventory.pharmacy_id == data.pharmacy_id
        )
    )
    if inv is None:
        inv = Inventory(medicine_id=data.medicine_id, pharmacy_id=data.pharmacy_id)
        db.add(inv)
    else:
        response.status_code = 200
    inv.availability_status = data.availability_status.value
    inv.quantity = data.quantity
    inv.last_verified_at = data.last_verified_at or utcnow()
    inv.source = data.source or "ручной ввод (админка)"
    inv.updated_by = admin.id
    db.commit()
    inv = db.scalar(select(Inventory).where(Inventory.id == inv.id).options(selectinload(Inventory.pharmacy)))
    return inventory_to_out(inv, get_settings().availability_stale_days)


# ---------- Студенческие заявки ----------
@router.get("/student-applications", response_model=Page[StudentApplicationOut], summary="Студенческие заявки")
def list_applications(
    status: ApplicationStatus | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(StudentApplication)
    if status:
        stmt = stmt.where(StudentApplication.status == status.value)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(StudentApplication.created_at.desc(), StudentApplication.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return Page(items=rows, total=total, page=page, page_size=page_size)


@router.patch(
    "/student-applications/{application_id}",
    response_model=StudentApplicationOut,
    summary="Изменить статус студенческой заявки",
)
def update_application_status(application_id: int, data: ApplicationStatusUpdate, db: Session = Depends(get_db)):
    app_ = db.get(StudentApplication, application_id)
    if app_ is None:
        raise HTTPException(404, "Заявка не найдена")
    app_.status = data.status.value
    db.commit()
    db.refresh(app_)
    return app_


# ---------- Импорт из CSV ----------
MAX_CSV_BYTES = 2 * 1024 * 1024


async def _read_csv(file: UploadFile) -> str:
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(413, "Файл больше 2 МБ")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Файл должен быть в кодировке UTF-8 (в Excel: «CSV UTF-8»)") from None


@router.post(
    "/import/pharmacies",
    summary="Импорт аптек из CSV (по умолчанию dry_run=true — только проверка)",
)
async def import_pharmacies_csv(
    file: UploadFile = File(...),
    dry_run: bool = Query(default=True, description="true — проверить, не записывая; false — записать"),
    db: Session = Depends(get_db),
):
    report = inventory_csv.import_pharmacies(db, await _read_csv(file), dry_run=dry_run)
    return {"dry_run": dry_run, **report.as_dict()}


@router.post(
    "/import/availability",
    summary="Импорт наличия из CSV (по умолчанию dry_run=true — только проверка)",
)
async def import_availability_csv(
    file: UploadFile = File(...),
    dry_run: bool = Query(default=True, description="true — проверить, не записывая; false — записать"),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    report = inventory_csv.import_availability(db, await _read_csv(file), dry_run=dry_run, user_id=admin.id)
    return {"dry_run": dry_run, **report.as_dict()}
