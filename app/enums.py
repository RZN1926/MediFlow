from enum import Enum


class UserRole(str, Enum):
    admin = "admin"
    pharmacy = "pharmacy"  # этап расширения
    patient = "patient"  # этап расширения


class AvailabilityStatus(str, Enum):
    in_stock = "in_stock"  # аптека подтвердила наличие
    out_of_stock = "out_of_stock"  # аптека подтвердила отсутствие
    on_request = "on_request"  # нужно уточнить наличие / поставку
    unknown = "unknown"  # достоверной информации нет или она устарела


class RequestStatus(str, Enum):
    new = "new"
    under_review = "under_review"
    found = "found"
    not_available = "not_available"
    closed = "closed"


class ApplicationStatus(str, Enum):
    new = "new"
    under_review = "under_review"
    accepted = "accepted"
    rejected = "rejected"
