from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.ratelimit import ensure_not_blocked, login_keys, login_limiter
from app.schemas import LoginRequest, TokenOut, UserOut
from app.security import DUMMY_HASH, create_access_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["Авторизация"])


def _authenticate(request: Request, db: Session, email: str, password: str) -> TokenOut:
    keys = login_keys(request, email)
    ensure_not_blocked(keys)
    user = db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    ok = verify_password(password, user.password_hash if user else DUMMY_HASH)
    if not user or not ok or not user.is_active:
        login_limiter.fail(keys)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Неверный email или пароль")
    login_limiter.reset(keys[:1])  # успешный вход сбрасывает счётчик по email
    token, expires_in = create_access_token(user.id, user.role)
    return TokenOut(access_token=token, expires_in=expires_in)


@router.post("/login", response_model=TokenOut, summary="Вход администратора (JSON)")
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    return _authenticate(request, db, data.email, data.password)


@router.post("/token", response_model=TokenOut, summary="Вход через форму (для кнопки Authorize в Swagger)")
def login_form(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    return _authenticate(request, db, form.username, form.password)


@router.get("/me", response_model=UserOut, summary="Текущий пользователь")
def me(user: User = Depends(get_current_user)):
    return user
