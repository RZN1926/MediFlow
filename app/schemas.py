import re
from datetime import datetime, timedelta, timezone
from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.enums import ApplicationStatus, AvailabilityStatus, RequestStatus

T = TypeVar("T")

_PHONE_CHARS = re.compile(r"^\+?[\d\s\-().]+$")


def normalize_phone(value: str) -> str:
    """Принимает +996 555 123-456, 0555123456 и т.п.; хранит '+996555123456' / '0555123456'."""
    value = value.strip()
    if not _PHONE_CHARS.match(value):
        raise ValueError("Телефон может содержать только цифры, пробелы, +, -, ( )")
    digits = re.sub(r"\D", "", value)
    if not 9 <= len(digits) <= 15:
        raise ValueError("Телефон должен содержать от 9 до 15 цифр")
    return ("+" if value.startswith("+") else "") + digits


def normalize_phones(value: str) -> str:
    parts = [p for p in re.split(r"[/;,]", value) if p.strip()]
    if not parts:
        raise ValueError("Телефон не указан")
    return " / ".join(normalize_phone(p) for p in parts)


def _clean(value: str) -> str:
    return " ".join(value.split())


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


# ---------- Auth ----------
class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=72)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(description="Время жизни токена в секундах")


class UserOut(ORMModel):
    id: int
    full_name: str
    email: str | None
    role: str


# ---------- Medicines ----------
class MedicineBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    active_ingredient: str | None = Field(default=None, max_length=200)
    dosage_form: str | None = Field(default=None, max_length=100)
    strength: str | None = Field(default=None, max_length=100)
    manufacturer: str | None = Field(default=None, max_length=300)
    registration_number: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=5000)
    registration_status: str | None = Field(
        default=None,
        max_length=100,
        description="Указывать только при наличии проверенного источника (source_note).",
    )
    source_note: str | None = Field(default=None, max_length=2000)
    is_demo: bool = Field(default=False, description="Тестовая запись — фронтенд обязан пометить её как демо.")

    @field_validator("name", "active_ingredient", "dosage_form", "strength", mode="before")
    @classmethod
    def _strip(cls, v):  # noqa: ANN001
        return _clean(v) if isinstance(v, str) else v

    @model_validator(mode="after")
    def _registration_needs_source(self):
        if self.registration_status and not self.source_note:
            raise ValueError("registration_status можно указывать только вместе с source_note (источник данных)")
        return self


class MedicineCreate(MedicineBase):
    pass


class MedicineUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    active_ingredient: str | None = Field(default=None, max_length=200)
    dosage_form: str | None = Field(default=None, max_length=100)
    strength: str | None = Field(default=None, max_length=100)
    manufacturer: str | None = Field(default=None, max_length=300)
    registration_number: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=5000)
    registration_status: str | None = Field(default=None, max_length=100)
    source_note: str | None = Field(default=None, max_length=2000)
    is_demo: bool | None = None


class MedicineOut(ORMModel):
    id: int
    name: str
    active_ingredient: str | None
    dosage_form: str | None
    strength: str | None
    manufacturer: str | None
    registration_number: str | None
    description: str | None
    registration_status: str | None
    source_note: str | None
    is_demo: bool
    created_at: datetime
    # Агрегат по аптекам. Считается только по НЕ устаревшим записям.
    availability_status: AvailabilityStatus = AvailabilityStatus.unknown
    pharmacies_in_stock: int = 0
    last_verified_at: datetime | None = None


# ---------- Pharmacies ----------
class PharmacyBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    region: str = Field(min_length=1, max_length=100)
    address: str = Field(min_length=1, max_length=300)
    phone: str | None = Field(default=None, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    verified: bool = False
    is_demo: bool = False

    @field_validator("name", "region", "address", mode="before")
    @classmethod
    def _strip(cls, v):  # noqa: ANN001
        return _clean(v) if isinstance(v, str) else v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phones(v) if v else None

    @model_validator(mode="after")
    def _coords_together(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude и longitude нужно указывать вместе")
        return self


class PharmacyCreate(PharmacyBase):
    pass


class PharmacyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    region: str | None = Field(default=None, min_length=1, max_length=100)
    address: str | None = Field(default=None, min_length=1, max_length=300)
    phone: str | None = Field(default=None, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    verified: bool | None = None
    is_demo: bool | None = None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phones(v) if v else None


class PharmacyOut(ORMModel):
    id: int
    name: str
    region: str
    address: str
    phone: str | None
    latitude: float | None
    longitude: float | None
    verified: bool
    is_demo: bool


# ---------- Availability ----------
class AvailabilityOut(BaseModel):
    id: int
    medicine_id: int
    pharmacy: PharmacyOut
    quantity: int | None
    availability_status: AvailabilityStatus = Field(description="Статус, который выставил администратор/аптека")
    effective_status: AvailabilityStatus = Field(
        description="Статус для показа пользователю: если запись устарела — unknown"
    )
    is_stale: bool = Field(description="True — информацию нужно перепроверить")
    last_verified_at: datetime
    source: str | None = Field(default=None, description="Как подтверждено: звонок, визит, фид аптеки…")


class AvailabilityUpsert(BaseModel):
    medicine_id: int
    pharmacy_id: int
    availability_status: AvailabilityStatus
    quantity: int | None = Field(default=None, ge=0, le=1_000_000)
    last_verified_at: datetime | None = Field(default=None, description="По умолчанию — текущее время")
    source: str | None = Field(default=None, max_length=200, description="Как подтверждено: звонок, визит, фид…")

    @field_validator("last_verified_at")
    @classmethod
    def _not_future(cls, v: datetime | None) -> datetime | None:
        if v is None:
            return v
        if v.tzinfo is None:
            v = v.replace(tzinfo=timezone.utc)
        if v > datetime.now(timezone.utc) + timedelta(minutes=5):
            raise ValueError("Дата подтверждения не может быть в будущем")
        return v

    @model_validator(mode="after")
    def _consistent(self):
        if self.availability_status == AvailabilityStatus.in_stock and self.quantity == 0:
            raise ValueError("Статус in_stock несовместим с quantity = 0")
        return self


# ---------- Requests ----------
class RequestCreate(BaseModel):
    medicine_id: int | None = Field(default=None, description="Если препарат выбран из каталога")
    medicine_name: str | None = Field(default=None, max_length=200)
    requested_quantity: int = Field(ge=1, le=10_000)
    region: str = Field(min_length=1, max_length=100)
    contact_phone: str = Field(max_length=32)
    comment: str | None = Field(default=None, max_length=1000)
    # Ловушка для ботов: поле скрыто от людей на фронтенде, заполненное — признак спама
    website: str | None = Field(default=None, max_length=200, exclude=True)

    @field_validator("medicine_name", "region", mode="before")
    @classmethod
    def _strip(cls, v):  # noqa: ANN001
        return _clean(v) if isinstance(v, str) else v

    @field_validator("contact_phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("comment", mode="before")
    @classmethod
    def _comment(cls, v):  # noqa: ANN001
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    @model_validator(mode="after")
    def _name_or_id(self):
        if not self.medicine_name and self.medicine_id is None:
            raise ValueError("Укажите medicine_name или medicine_id")
        return self


class RequestCreated(ORMModel):
    id: int
    medicine_name: str
    status: RequestStatus
    created_at: datetime


class RequestAdminOut(ORMModel):
    id: int
    medicine_id: int | None
    medicine_name: str
    requested_quantity: int
    region: str
    contact_phone: str
    comment: str | None
    status: RequestStatus
    created_at: datetime
    updated_at: datetime


class RequestStatusUpdate(BaseModel):
    status: RequestStatus


# ---------- Student applications ----------
class StudentApplicationCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    university: str = Field(min_length=2, max_length=200)
    specialty: str = Field(min_length=2, max_length=200)
    email: EmailStr
    interest_area: str = Field(min_length=3, max_length=2000)

    @field_validator("full_name", "university", "specialty", mode="before")
    @classmethod
    def _strip(cls, v):  # noqa: ANN001
        return _clean(v) if isinstance(v, str) else v


class StudentApplicationCreated(ORMModel):
    id: int
    status: ApplicationStatus
    created_at: datetime


class StudentApplicationOut(ORMModel):
    id: int
    full_name: str
    university: str
    specialty: str
    email: str
    interest_area: str
    status: ApplicationStatus
    created_at: datetime


class ApplicationStatusUpdate(BaseModel):
    status: ApplicationStatus
