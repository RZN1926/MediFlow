from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import StudentApplication
from app.schemas import StudentApplicationCreate, StudentApplicationCreated

router = APIRouter(prefix="/api/student-applications", tags=["Студенческая программа"])


@router.post("", response_model=StudentApplicationCreated, status_code=201, summary="Отправить заявку студента")
def create_application(data: StudentApplicationCreate, db: Session = Depends(get_db)):
    app_ = StudentApplication(**data.model_dump())
    db.add(app_)
    db.commit()
    db.refresh(app_)
    return app_
