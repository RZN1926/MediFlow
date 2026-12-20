from datetime import datetime, timedelta, timezone

import pytest

from app.config import get_settings

REQ = {
    "medicine_name": "Редкий препарат",
    "requested_quantity": 2,
    "region": "Бишкек",
    "contact_phone": "+996 555 123-456",
}


def mk_med(client, h, **kw):
    body = {"name": "Парацетамол", "active_ingredient": "Парацетамол", "dosage_form": "Таблетки", "strength": "500 мг"}
    body.update(kw)
    r = client.post("/api/admin/medicines", json=body, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def mk_pharm(client, h, **kw):
    body = {"name": "Аптека 1", "region": "Бишкек", "address": "ул. Тест, 1", "latitude": 42.87, "longitude": 74.57}
    body.update(kw)
    r = client.post("/api/admin/pharmacies", json=body, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def set_av(client, h, med, ph, status="in_stock", qty=5, when=None):
    body = {"medicine_id": med["id"], "pharmacy_id": ph["id"], "availability_status": status, "quantity": qty}
    if when:
        body["last_verified_at"] = when.isoformat()
    return client.post("/api/admin/availability", json=body, headers=h)


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


# --- AC-02 / AC-03: поиск и карточка ---
def test_search_by_name_and_ingredient_case_insensitive(client, admin_headers):
    mk_med(client, admin_headers, name="Нурофен", active_ingredient="Ибупрофен")
    mk_med(client, admin_headers, name="Парацетамол", active_ingredient="Парацетамол")
    assert [m["name"] for m in client.get("/api/medicines/search", params={"q": "нурОФ"}).json()] == ["Нурофен"]
    assert [m["name"] for m in client.get("/api/medicines/search", params={"q": "ибупр"}).json()] == ["Нурофен"]
    page = client.get("/api/medicines", params={"q": "ПАРАЦ"}).json()
    assert page["total"] == 1 and page["items"][0]["name"] == "Парацетамол"


def test_search_escapes_wildcards_and_empty(client, admin_headers):
    mk_med(client, admin_headers)
    assert client.get("/api/medicines/search", params={"q": "%"}).json() == []
    assert client.get("/api/medicines/search", params={"q": "_"}).json() == []
    assert client.get("/api/medicines/search", params={"q": "   "}).json() == []
    assert client.get("/api/medicines/search").status_code == 422


def test_pagination_and_card(client, admin_headers):
    for i in range(5):
        mk_med(client, admin_headers, name=f"Препарат {i}")
    p = client.get("/api/medicines", params={"page": 2, "page_size": 2}).json()
    assert p["total"] == 5 and len(p["items"]) == 2 and p["page"] == 2
    mid = p["items"][0]["id"]
    assert client.get(f"/api/medicines/{mid}").json()["id"] == mid
    assert client.get("/api/medicines/9999").status_code == 404


# --- AC-04: наличие, дата, устаревание ---
def test_availability_fresh_and_stale(client, admin_headers):
    med, p1, p2 = mk_med(client, admin_headers), mk_pharm(client, admin_headers), mk_pharm(client, admin_headers, name="Аптека 2")
    assert set_av(client, admin_headers, med, p1).status_code == 201
    old = datetime.now(timezone.utc) - timedelta(days=30)
    assert set_av(client, admin_headers, med, p2, when=old).status_code == 201

    rows = client.get("/api/availability", params={"medicine_id": med["id"]}).json()
    by_ph = {r["pharmacy"]["id"]: r for r in rows}
    assert by_ph[p1["id"]]["effective_status"] == "in_stock" and by_ph[p1["id"]]["is_stale"] is False
    stale = by_ph[p2["id"]]
    assert stale["availability_status"] == "in_stock"  # что записали
    assert stale["effective_status"] == "unknown" and stale["is_stale"] is True  # что можно показывать
    assert rows[0]["pharmacy"]["id"] == p1["id"]  # свежее наличие первым
    assert all(r["last_verified_at"] for r in rows)


def test_stale_only_never_reports_in_stock(client, admin_headers):
    med, ph = mk_med(client, admin_headers), mk_pharm(client, admin_headers)
    set_av(client, admin_headers, med, ph, when=datetime.now(timezone.utc) - timedelta(days=60))
    assert client.get(f"/api/medicines/{med['id']}").json()["availability_status"] == "unknown"
    assert client.get(f"/api/medicines/{med['id']}").json()["pharmacies_in_stock"] == 0


def test_medicine_without_inventory_is_unknown(client, admin_headers):
    med = mk_med(client, admin_headers)
    assert med["availability_status"] == "unknown"
    assert client.get("/api/availability", params={"medicine_id": med["id"]}).json() == []
    assert client.get("/api/availability", params={"medicine_id": 12345}).status_code == 404


def test_catalog_aggregate_status(client, admin_headers):
    med, ph = mk_med(client, admin_headers), mk_pharm(client, admin_headers)
    set_av(client, admin_headers, med, ph, "in_stock")
    item = client.get("/api/medicines").json()["items"][0]
    assert item["availability_status"] == "in_stock" and item["pharmacies_in_stock"] == 1


def test_catalog_region_filter(client, admin_headers):
    h = admin_headers
    para, nuro, aspirin = mk_med(client, h), mk_med(client, h, name="Нурофен"), mk_med(client, h, name="Аспирин")
    bish = mk_pharm(client, h, name="Бишкек-1", region="Бишкек")
    osh = mk_pharm(client, h, name="Ош-1", region="Ош", address="ул. Ош, 2")
    set_av(client, h, para, bish, "in_stock")
    set_av(client, h, para, osh, "out_of_stock", qty=0)
    set_av(client, h, nuro, osh, "in_stock")
    # aspirin — без записей о наличии

    def names(**params):
        return [m["name"] for m in client.get("/api/medicines", params=params).json()["items"]]

    assert names() == ["Аспирин", "Нурофен", "Парацетамол"]
    assert names(region="Бишкек") == ["Парацетамол"]
    assert names(region="  ош ") == ["Нурофен", "Парацетамол"]  # регистр и пробелы не важны
    assert names(region="Нарынская область") == []
    assert names(region="   ") == ["Аспирин", "Нурофен", "Парацетамол"]  # пустой = без фильтра
    # сочетается с поиском, формой выпуска и пагинацией
    assert names(region="Ош", q="нуро") == ["Нурофен"]
    assert names(region="Ош", dosage_form="Сироп") == []
    page = client.get("/api/medicines", params={"region": "Ош", "page_size": 1, "page": 2}).json()
    assert page["total"] == 2 and [m["name"] for m in page["items"]] == ["Парацетамол"]
    assert client.get("/api/medicines", params={"region": "x" * 101}).status_code == 422


def test_catalog_region_status_counts_only_region(client, admin_headers):
    h = admin_headers
    med = mk_med(client, h)
    bish = mk_pharm(client, h, name="Бишкек-1", region="Бишкек")
    osh = mk_pharm(client, h, name="Ош-1", region="Ош", address="ул. Ош, 2")
    old = datetime.now(timezone.utc) - timedelta(days=30)
    set_av(client, h, med, bish, "in_stock")
    set_av(client, h, med, osh, "in_stock", when=old)  # устаревшая запись

    overall = client.get("/api/medicines").json()["items"][0]
    assert overall["availability_status"] == "in_stock" and overall["pharmacies_in_stock"] == 1

    in_osh = client.get("/api/medicines", params={"region": "Ош"}).json()["items"][0]
    assert in_osh["availability_status"] == "unknown" and in_osh["pharmacies_in_stock"] == 0
    assert in_osh["last_verified_at"].startswith(old.date().isoformat())

    in_bish = client.get("/api/medicines", params={"region": "Бишкек"}).json()["items"][0]
    assert in_bish["availability_status"] == "in_stock" and in_bish["pharmacies_in_stock"] == 1


def test_upsert_availability_no_duplicates(client, admin_headers):
    med, ph = mk_med(client, admin_headers), mk_pharm(client, admin_headers)
    assert set_av(client, admin_headers, med, ph, "in_stock").status_code == 201
    r = set_av(client, admin_headers, med, ph, "out_of_stock", qty=0)
    assert r.status_code == 200 and r.json()["availability_status"] == "out_of_stock"
    assert len(client.get("/api/availability", params={"medicine_id": med["id"]}).json()) == 1


def test_availability_validation(client, admin_headers):
    med, ph = mk_med(client, admin_headers), mk_pharm(client, admin_headers)
    assert set_av(client, admin_headers, med, ph, "in_stock", qty=0).status_code == 422
    future = datetime.now(timezone.utc) + timedelta(days=2)
    assert set_av(client, admin_headers, med, ph, when=future).status_code == 422
    assert set_av(client, admin_headers, {"id": 999}, ph).status_code == 404
    assert set_av(client, admin_headers, med, {"id": 999}).status_code == 404
    bad = client.post("/api/admin/availability", json={"medicine_id": med["id"], "pharmacy_id": ph["id"], "availability_status": "maybe"}, headers=admin_headers)
    assert bad.status_code == 422


# --- Аптеки ---
def test_pharmacies_filters(client, admin_headers):
    mk_pharm(client, admin_headers, name="A", region="Бишкек")
    mk_pharm(client, admin_headers, name="B", region="Ош", latitude=None, longitude=None)
    assert len(client.get("/api/pharmacies").json()) == 2
    assert [p["name"] for p in client.get("/api/pharmacies", params={"region": "ош"}).json()] == ["B"]
    assert [p["name"] for p in client.get("/api/pharmacies", params={"with_coordinates": True}).json()] == ["A"]


def test_pharmacy_validation(client, admin_headers):
    bad = {"name": "X", "region": "Бишкек", "address": "Y"}
    assert client.post("/api/admin/pharmacies", json={**bad, "latitude": 95, "longitude": 10}, headers=admin_headers).status_code == 422
    assert client.post("/api/admin/pharmacies", json={**bad, "latitude": 42.0}, headers=admin_headers).status_code == 422
    assert client.post("/api/admin/pharmacies", json={**bad, "phone": "abc"}, headers=admin_headers).status_code == 422


# --- AC-05 / AC-06: запросы ---
def test_create_request_ok_status_new(client, admin_headers):
    r = client.post("/api/requests", json=REQ)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "new" and body["id"] and body["created_at"]
    assert "contact_phone" not in body  # публичный ответ не возвращает контакты
    listed = client.get("/api/admin/requests", headers=admin_headers).json()
    assert listed["total"] == 1
    item = listed["items"][0]
    assert item["medicine_id"] is None and item["medicine_name"] == "Редкий препарат"
    assert item["contact_phone"] == "+996555123456"


def test_request_with_catalog_medicine_fills_name(client, admin_headers):
    med = mk_med(client, admin_headers)
    body = {k: v for k, v in REQ.items() if k != "medicine_name"} | {"medicine_id": med["id"]}
    assert client.post("/api/requests", json=body).status_code == 201
    assert client.get("/api/admin/requests", headers=admin_headers).json()["items"][0]["medicine_name"] == "Парацетамол"


@pytest.mark.parametrize(
    "patch",
    [
        {"contact_phone": "12"},
        {"contact_phone": "не телефон"},
        {"requested_quantity": 0},
        {"requested_quantity": -1},
        {"region": ""},
        {"medicine_name": None},
        {"medicine_id": 424242},
        {"comment": "x" * 1001},
    ],
)
def test_invalid_request_not_created(client, admin_headers, patch):
    r = client.post("/api/requests", json={**REQ, **patch})
    assert r.status_code == 422
    assert client.get("/api/admin/requests", headers=admin_headers).json()["total"] == 0


def test_missing_required_fields(client):
    assert client.post("/api/requests", json={}).status_code == 422


# --- AC-07: админ-доступ ---
ADMIN_ENDPOINTS = [
    ("get", "/api/admin/requests", None),
    ("patch", "/api/admin/requests/1", {"status": "closed"}),
    ("post", "/api/admin/medicines", {"name": "X"}),
    ("patch", "/api/admin/medicines/1", {"name": "Y"}),
    ("post", "/api/admin/pharmacies", {"name": "X", "region": "R", "address": "A"}),
    ("post", "/api/admin/availability", {"medicine_id": 1, "pharmacy_id": 1, "availability_status": "in_stock"}),
    ("get", "/api/admin/student-applications", None),
]


@pytest.mark.parametrize("method,url,body", ADMIN_ENDPOINTS)
def test_admin_requires_auth(client, method, url, body):
    assert getattr(client, method)(url, **({"json": body} if body else {})).status_code == 401
    bad = {"Authorization": "Bearer garbage"}
    assert getattr(client, method)(url, headers=bad, **({"json": body} if body else {})).status_code == 401


def test_login(client):
    assert client.post("/api/auth/login", json={"email": "admin@test.kg", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nobody@test.kg", "password": "x"}).status_code == 401
    ok = client.post("/api/auth/login", json={"email": "ADMIN@test.kg", "password": "admin-pass-123"})
    assert ok.status_code == 200 and ok.json()["token_type"] == "bearer"
    form = client.post("/api/auth/token", data={"username": "admin@test.kg", "password": "admin-pass-123"})
    assert form.status_code == 200
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {ok.json()['access_token']}"})
    assert me.json()["role"] == "admin"


def test_non_admin_forbidden(client):
    from app.database import SessionLocal
    from app.models import User
    from app.security import hash_password

    with SessionLocal() as db:
        db.add(User(full_name="P", email="p@test.kg", password_hash=hash_password("pharm-pass"), role="pharmacy"))
        db.commit()
    tok = client.post("/api/auth/login", json={"email": "p@test.kg", "password": "pharm-pass"}).json()["access_token"]
    assert client.get("/api/admin/requests", headers={"Authorization": f"Bearer {tok}"}).status_code == 403


def test_expired_token_rejected(client, monkeypatch):
    import jwt
    from app.config import get_settings

    s = get_settings()
    expired = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}, s.secret_key, algorithm=s.jwt_algorithm)
    assert client.get("/api/admin/requests", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


# --- AC-08: статусы запросов ---
def test_admin_updates_request_status(client, admin_headers):
    rid = client.post("/api/requests", json=REQ).json()["id"]
    r = client.patch(f"/api/admin/requests/{rid}", json={"status": "under_review"}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["status"] == "under_review"
    assert client.patch(f"/api/admin/requests/{rid}", json={"status": "nope"}, headers=admin_headers).status_code == 422
    assert client.patch("/api/admin/requests/999", json={"status": "closed"}, headers=admin_headers).status_code == 404
    flt = client.get("/api/admin/requests", params={"status": "under_review"}, headers=admin_headers).json()
    assert flt["total"] == 1
    assert client.get("/api/admin/requests", params={"status": "new"}, headers=admin_headers).json()["total"] == 0


# --- Админ: лекарства ---
def test_admin_medicine_crud_and_registration_rule(client, admin_headers):
    med = mk_med(client, admin_headers)
    r = client.patch(f"/api/admin/medicines/{med['id']}", json={"strength": "1000 мг"}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["strength"] == "1000 мг" and r.json()["name"] == "Парацетамол"
    assert client.patch(f"/api/admin/medicines/{med['id']}", json={"registration_status": "Зарегистрирован"}, headers=admin_headers).status_code == 422
    ok = client.patch(f"/api/admin/medicines/{med['id']}", json={"registration_status": "Зарегистрирован", "source_note": "Реестр ЛС, проверено"}, headers=admin_headers)
    assert ok.status_code == 200
    assert client.post("/api/admin/medicines", json={"name": "", }, headers=admin_headers).status_code == 422
    assert client.patch("/api/admin/medicines/999", json={"name": "Z"}, headers=admin_headers).status_code == 404


def test_demo_flag_exposed(client, admin_headers):
    mk_med(client, admin_headers, is_demo=True)
    mk_pharm(client, admin_headers, is_demo=True)
    assert client.get("/api/medicines").json()["items"][0]["is_demo"] is True
    assert client.get("/api/pharmacies").json()[0]["is_demo"] is True


# --- Студенты ---
def test_student_application(client, admin_headers):
    body = {"full_name": "Айбек Тестов", "university": "КГМА", "specialty": "Фармация", "email": "a@test.kg", "interest_area": "Исследование аналогов"}
    r = client.post("/api/student-applications", json=body)
    assert r.status_code == 201 and r.json()["status"] == "new"
    assert client.post("/api/student-applications", json={**body, "email": "bad"}).status_code == 422
    lst = client.get("/api/admin/student-applications", headers=admin_headers).json()
    assert lst["total"] == 1
    aid = lst["items"][0]["id"]
    up = client.patch(f"/api/admin/student-applications/{aid}", json={"status": "accepted"}, headers=admin_headers)
    assert up.json()["status"] == "accepted"


def test_regions(client):
    assert "Бишкек" in client.get("/api/regions").json()


def test_login_rate_limit(client):
    bad = {"email": "admin@test.kg", "password": "wrong"}
    for _ in range(5):
        assert client.post("/api/auth/login", json=bad).status_code == 401
    blocked = client.post("/api/auth/login", json=bad)
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0
    # даже верный пароль не проходит, пока действует блокировка
    good = {"email": "admin@test.kg", "password": "admin-pass-123"}
    assert client.post("/api/auth/login", json=good).status_code == 429
    # другой аккаунт с того же IP тоже блокируется по IP
    assert client.post("/api/auth/login", json={"email": "x@test.kg", "password": "x"}).status_code == 429


def test_successful_login_resets_email_counter(client):
    # разные IP, чтобы проверять именно счётчик по email
    def post(payload, n):
        return client.post("/api/auth/login", json=payload, headers={"X-Real-IP": f"10.0.0.{n}"})

    bad = {"email": "admin@test.kg", "password": "wrong"}
    good = {"email": "admin@test.kg", "password": "admin-pass-123"}
    for n in range(4):
        assert post(bad, n).status_code == 401
    assert post(good, 10).status_code == 200
    for n in range(20, 24):
        assert post(bad, n).status_code == 401


def test_admin_endpoints_require_token(client):
    assert client.get("/api/admin/requests").status_code == 401
    assert client.post("/api/admin/import/availability").status_code in (401, 403)


# --- защита POST /api/requests от спама ---
def test_request_rate_limit_per_ip(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "request_rate_limit_ip", 2)
    for i in range(2):
        assert client.post("/api/requests", json={**REQ, "contact_phone": f"+99655512345{i}"}).status_code == 201
    blocked = client.post("/api/requests", json={**REQ, "contact_phone": "+996700000000"})
    assert blocked.status_code == 429 and int(blocked.headers["Retry-After"]) > 0
    # другой IP (за nginx — X-Real-IP) не заблокирован
    other = client.post("/api/requests", json={**REQ, "contact_phone": "+996700000000"}, headers={"X-Real-IP": "10.0.0.2"})
    assert other.status_code == 201


def test_request_rate_limit_per_phone_across_ips_and_formats(client, admin_headers, monkeypatch):
    monkeypatch.setattr(get_settings(), "request_rate_limit_phone", 2)
    assert client.post("/api/requests", json=REQ, headers={"X-Real-IP": "10.0.0.1"}).status_code == 201
    assert client.post("/api/requests", json=REQ, headers={"X-Real-IP": "10.0.0.2"}).status_code == 201
    # тот же номер в местном формате и с другого IP
    r = client.post("/api/requests", json={**REQ, "contact_phone": "0555 123 456"}, headers={"X-Real-IP": "10.0.0.3"})
    assert r.status_code == 429
    assert client.get("/api/admin/requests", headers=admin_headers).json()["total"] == 2


def test_request_daily_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "request_daily_limit", 1)
    assert client.post("/api/requests", json=REQ).status_code == 201
    r = client.post("/api/requests", json={**REQ, "contact_phone": "+996700000000"}, headers={"X-Real-IP": "10.0.0.9"})
    assert r.status_code == 429


def test_invalid_request_does_not_consume_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "request_rate_limit_ip", 1)
    assert client.post("/api/requests", json={**REQ, "contact_phone": "12"}).status_code == 422
    assert client.post("/api/requests", json={**REQ, "medicine_id": 424242}).status_code == 422
    assert client.post("/api/requests", json=REQ).status_code == 201


def test_honeypot_rejected(client, admin_headers):
    r = client.post("/api/requests", json={**REQ, "website": "http://spam.example"})
    assert r.status_code == 400
    assert client.get("/api/admin/requests", headers=admin_headers).json()["total"] == 0
    # пустая ловушка (так шлёт фронтенд) не мешает
    assert client.post("/api/requests", json={**REQ, "website": ""}).status_code == 201


def test_dosage_forms(client, admin_headers):
    assert client.get("/api/medicines/forms").json() == []
    mk_med(client, admin_headers, name="А", dosage_form="Таблетки")
    mk_med(client, admin_headers, name="Б", dosage_form="таблетки")
    mk_med(client, admin_headers, name="В", dosage_form="сироп")
    mk_med(client, admin_headers, name="Г", dosage_form=None)
    r = client.get("/api/medicines/forms")
    assert r.status_code == 200
    assert r.json() == ["сироп", "Таблетки"]
