from sqlalchemy import select

from app import database
from app.importers import ndb
from app.models import Medicine

ROW = {
    "medicineObjectId": "1",
    "brandName": " Крестат EZ",
    "inn": "розувастатин",
    "drugForm": "таблетки, покрытые пленочной оболочкой",
    "manufacturerCompany": "CCL Pharmaceuticals (Pvt.) Ltd. (Пакистан)",
    "licenseNumber": "KG..1.3.309.12291-2025",
    "status": "Действует",
}


def test_normalize_trims_and_keeps_status():
    n = ndb.normalize(ROW)
    assert n["name"] == "Крестат EZ" and n["status"] == "Действует"
    assert ndb.normalize({**ROW, "brandName": "  "}) is None


def test_import_collapses_duplicates_and_is_idempotent(client):
    rows = [ROW, {**ROW, "medicineObjectId": "2"}, {**ROW, "medicineObjectId": "3"},
            {**ROW, "brandName": "Вацивокс", "inn": "валацикловир", "licenseNumber": "KG..1"}]
    with database.SessionLocal() as db:
        st = ndb.import_rows(db, rows)
        assert st["created"] == 2 and st["duplicates"] == 2
        st2 = ndb.import_rows(db, rows)
        assert st2["created"] == 0 and st2["updated"] == 2
        meds = db.scalars(select(Medicine)).all()
        assert len(meds) == 2
        m = next(x for x in meds if x.name == "Крестат EZ")
        assert m.manufacturer.startswith("CCL") and m.registration_number == "KG..1.3.309.12291-2025"
        assert m.registration_status == "Действует" and "ndb.med.kg" in m.source_note
        assert m.strength is None and m.is_demo is False


def test_any_status_is_imported_and_updated(client):
    with database.SessionLocal() as db:
        ndb.import_rows(db, [{**ROW, "status": "Приостановлено"}])
        assert db.scalars(select(Medicine)).one().registration_status == "Приостановлено"
        ndb.import_rows(db, [ROW])
        assert db.scalars(select(Medicine)).one().registration_status == "Действует"


def test_import_keeps_manual_fields(client):
    with database.SessionLocal() as db:
        ndb.import_rows(db, [ROW])
        m = db.scalars(select(Medicine)).one()
        m.strength, m.description = "10 мг", "вручную"
        db.commit()
        ndb.import_rows(db, [ROW])
        m = db.scalars(select(Medicine)).one()
        assert m.strength == "10 мг" and m.description == "вручную"


def test_iter_pages_uses_actual_page_length_and_stops():
    data = [dict(ROW, medicineObjectId=str(i), brandName=f"P{i}") for i in range(7)]
    calls = []

    def fake(skip, take):
        calls.append((skip, take))
        return {"data": data[skip:skip + min(take, 3)], "totalCount": 7}  # сервер режет страницу до 3

    got = [len(rows) for rows, _ in ndb.iter_pages(fake, 100, None, 0)]
    assert got == [3, 3, 1] and [c[0] for c in calls] == [0, 3, 6]


def test_iter_pages_respects_limit():
    def fake(skip, take):
        return {"data": [ROW] * take, "totalCount": 1000}

    assert sum(len(r) for r, _ in ndb.iter_pages(fake, 50, 120, 0)) == 120


def test_manual_medicines_with_null_registry_key_allowed(client, admin_headers):
    for n in ("A", "B"):
        assert client.post("/api/admin/medicines", json={"name": n}, headers=admin_headers).status_code == 201
