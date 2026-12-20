from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.enums import RequestStatus
from app.models import Medicine, MedicineRequest
from app.ratelimit import client_ip, request_limiter
from app.schemas import RequestCreate, RequestCreated

router = APIRouter(prefix="/api/requests", tags=["Запросы пациентов"])


def _phone_key(phone: str) -> str:
    # +996555123456 и 0555123456 — один и тот же номер: сравниваем по последним 9 цифрам
    return phone.lstrip("+")[-9:]


def _check_spam(request: Request, data: RequestCreate) -> None:
    if data.website:
        # Не объясняем боту, на чём он попался
        raise HTTPException(400, "Не удалось отправить запрос. Обновите страницу и попробуйте снова.")
    s = get_settings()
    wait = request_limiter.hit(
        [
            (f"ip:{client_ip(request)}", s.request_rate_limit_ip, s.request_rate_limit_ip_window_seconds),
            (f"phone:{_phone_key(data.contact_phone)}", s.request_rate_limit_phone, s.request_rate_limit_phone_window_seconds),
            ("global:day", s.request_daily_limit, 86400),
        ]
    )
    if wait:
        raise HTTPException(
            429,
            "Слишком много запросов. Попробуйте позже.",
            headers={"Retry-After": str(wait)},
        )


@router.post("", response_model=RequestCreated, status_code=201, summary="Создать запрос на поиск лекарства")
def create_request(data: RequestCreate, request: Request, db: Session = Depends(get_db)):
    name = data.medicine_name
    if data.medicine_id is not None:
        med = db.get(Medicine, data.medicine_id)
        if med is None:
            raise HTTPException(422, "Препарат с таким medicine_id не найден в каталоге")
        name = name or med.name
    # Лимит считаем только для валидных запросов: ошибка в форме не съедает попытку
    _check_spam(request, data)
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
