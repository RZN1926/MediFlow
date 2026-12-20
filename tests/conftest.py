import os

# настройки до импорта приложения
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAIL"] = "admin@test.kg"
os.environ["ADMIN_PASSWORD"] = "admin-pass-123"
os.environ["AVAILABILITY_STALE_DAYS"] = "7"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import database  # noqa: E402
from app.ratelimit import chat_limiter, login_limiter, request_limiter  # noqa: E402
from app.main import app, ensure_admin  # noqa: E402
from app.models import Base  # noqa: E402


@pytest.fixture()
def client():
    login_limiter.reset()
    chat_limiter.reset()
    request_limiter.reset()
    Base.metadata.drop_all(bind=database.engine)
    Base.metadata.create_all(bind=database.engine)
    ensure_admin()
    with TestClient(app) as c:  # lifespan тоже отработает (idempotent)
        yield c


@pytest.fixture()
def admin_headers(client):
    r = client.post("/api/auth/login", json={"email": "admin@test.kg", "password": "admin-pass-123"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
