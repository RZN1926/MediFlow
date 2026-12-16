from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select

from app.config import get_settings
from app.database import SessionLocal, engine
from app.enums import UserRole
from app.models import Base, User
from app.routers import admin, auth, availability, chat, medicines, pharmacies, requests, student_applications
from app.security import hash_password

# Регионы Кыргызстана — для выпадающего списка в форме запроса
REGIONS = [
    "Бишкек",
    "Ош",
    "Чуйская область",
    "Иссык-Кульская область",
    "Нарынская область",
    "Таласская область",
    "Джалал-Абадская область",
    "Баткенская область",
    "Ошская область",
]


def ensure_admin() -> None:
    settings = get_settings()
    with SessionLocal() as db:
        exists = db.scalar(select(User).where(func.lower(User.email) == settings.admin_email.lower()))
        if exists is None:
            db.add(
                User(
                    full_name=settings.admin_full_name,
                    email=settings.admin_email.lower(),
                    password_hash=hash_password(settings.admin_password),
                    role=UserRole.admin.value,
                )
            )
            db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Для хакатона — create_all. Для продакшена подключить Alembic.
    Base.metadata.create_all(bind=engine)
    ensure_admin()
    yield


_is_prod = get_settings().environment == "production"

app = FastAPI(
    # В production Swagger и схема API закрыты (в разработке доступны на /docs)
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
    title="Medicine Access API",
    version="1.0.0",
    description=(
        "Backend MVP платформы поиска лекарств и отправки запросов.\n\n"
        "**Важно:** сервис информационный. Наличие подтверждается только записью аптеки с датой проверки; "
        "устаревшие записи отдаются со статусом `unknown`. Демонстрационные данные помечены `is_demo = true`."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (
    auth.router,
    medicines.router,
    pharmacies.router,
    availability.router,
    requests.router,
    student_applications.router,
    chat.router,
    admin.router,
):
    app.include_router(r)


@app.get("/api/health", tags=["Служебное"], summary="Проверка работоспособности")
def health():
    return {"status": "ok"}


@app.get("/api/regions", tags=["Служебное"], summary="Список регионов для форм")
def regions():
    return REGIONS
