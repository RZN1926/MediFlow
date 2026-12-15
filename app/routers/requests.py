from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.enums import RequestStatus
from app.models import Medicine, MedicineRequest
from app.schemas import RequestCreate, RequestCreated

router = APIRouter(prefix="/api/requests", tags=["Запросы пациентов"])


@router.post("", response_model=RequestCreated, status_code=201, summary="Создать запрос на поиск лекарства")
def create_request(data: RequestCreate, db: Session = Depends(get_db)):
    name = data.medicine_name
    if data.medicine_id is not None:
        med = db.get(Medicine, data.medicine_id)
        if med is None:
            raise HTTPException(422, "Препарат с таким medicine_id не найден в каталоге")
        name = name or med.name
    # Препарата может не быть в каталоге — тогда сохраняем введённое название
    req = MedicineRequest(
        medicine_id=data.medicine_id,
        medicine_name=name,
        requested_quantity=data.requested_quantity,
        region=data.region,
        contact_phone=data.contact_phone,
        comment=data.comment,
        status=RequestStatus.new.value,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req
