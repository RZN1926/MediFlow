from sqlalchemy import select

from app import database, seed
from app.importers import inventory_csv as ic
from app.models import Inventory, Medicine, MedicineRequest, Pharmacy

PHARMACIES = (
    "name,region,address,phone,latitude,longitude,verified\n"
    "Фармамир,Бишкек,ул. Ленина 1,+996 555 123 456,42.87,74.57,да\n"
    "Фармамир,Бишкек,пр. Мира 5,,,,нет\n"
    "Аптека Ош,Ош,ул. Курманжан 3,0555123456,,,\n"
)


def seed_meds(db):
    db.add_all([
        Medicine(name="Нурофен", active_ingredient="ибупрофен", dosage_form="таблетки, покрытые оболочкой",
                 manufacturer="Reckitt", registration_number="KG-1"),
        Medicine(name="Нурофен", active_ingredient="ибупрофен", dosage_form="суспензия",
                 manufacturer="Reckitt", registration_number="KG-2"),
        Medicine(name="Вацивокс", active_ingredient="валацикловир", dosage_form="таблетки", registration_number="KG-3"),
    ])
    db.commit()


def test_pharmacies_import_validates_and_is_idempotent(client):
    with database.SessionLocal() as db:
        r = ic.import_pharmacies(db, PHARMACIES)
        assert r.counts == {"created": 3, "updated": 0, "errors": 0}
        r = ic.import_pharmacies(db, PHARMACIES)
        assert r.counts == {"created": 0, "updated": 3, "errors": 0}
        assert len(db.scalars(select(Pharmacy)).all()) == 3
        bad = ic.import_pharmacies(db, "name,region,address,phone\nX,Марс,ул. 1,\nY,Бишкек,ул. 2,abc\n")
        assert bad.counts["errors"] == 2


def test_pharmacies_semicolon_bom_and_russian_headers(client):
    text = "﻿название;регион;адрес\nАптека;Бишкек;ул. Тест 1\n"
    with database.SessionLocal() as db:
        assert ic.import_pharmacies(db, text).counts["created"] == 1


def test_availability_import_resolves_and_reports_ambiguity(client):
    with database.SessionLocal() as db:
        seed_meds(db)
        ic.import_pharmacies(db, PHARMACIES)
        text = (
            "pharmacy,address,medicine,dosage_form,status,quantity,checked_at,source\n"
            "Аптека Ош,,Вацивокс,,есть,10,15.12.2026,звонок\n"          # ok
            "Аптека Ош,,Нурофен,,in_stock,5,,звонок\n"                   # неоднозначно (2 формы)
            "Аптека Ош,,Нурофен,суспензия,out_of_stock,0,,визит\n"       # ok по форме
            "Фармамир,,Вацивокс,,in_stock,3,,звонок\n"                   # неоднозначная аптека
            "Фармамир,мира,Вацивокс,,in_stock,3,,\n"                     # нет source
            "Аптека Ош,,Несуществующий,,in_stock,1,,звонок\n"            # не найден
            "Аптека Ош,,валацикловир,,in_stock,0,,звонок\n"              # in_stock + 0
        )
        r = ic.import_availability(db, text)
        assert r.counts == {"created": 2, "updated": 0, "errors": 5}
        amb = next(x for x in r.rows if x.line == 3)
        assert "Неоднозначно" in amb.message and len(amb.candidates) == 2 and "KG-1" in amb.candidates[0]
        inv = db.scalars(select(Inventory)).all()
        assert {i.source for i in inv} == {"звонок", "визит"}


def test_availability_dry_run_and_rerun_updates(client):
    with database.SessionLocal() as db:
        seed_meds(db)
        ic.import_pharmacies(db, PHARMACIES)
        text = "pharmacy,registration_number,status,source\nАптека Ош,KG-3,in_stock,звонок\n"
        assert ic.import_availability(db, text, dry_run=True).counts["created"] == 1
        assert db.scalars(select(Inventory)).all() == []
        assert ic.import_availability(db, text).counts["created"] == 1
        assert ic.import_availability(db, text.replace("in_stock", "out_of_stock")).counts["updated"] == 1
        assert db.scalars(select(Inventory)).one().availability_status == "out_of_stock"


def test_same_pair_twice_in_file_does_not_duplicate(client):
    with database.SessionLocal() as db:
        seed_meds(db)
        ic.import_pharmacies(db, PHARMACIES)
        text = ("pharmacy,registration_number,status,source\n"
                "Аптека Ош,KG-3,in_stock,звонок\nАптека Ош,KG-3,out_of_stock,визит\n")
        assert ic.import_availability(db, text).counts == {"created": 1, "updated": 1, "errors": 0}
        assert db.scalars(select(Inventory)).one().availability_status == "out_of_stock"


def test_admin_endpoint_dry_run_default_and_write(client, admin_headers):
    files = {"file": ("p.csv", PHARMACIES.encode("utf-8"), "text/csv")}
    r = client.post("/api/admin/import/pharmacies", files=files, headers=admin_headers)
    assert r.status_code == 200 and r.json()["dry_run"] is True and r.json()["created"] == 3
    assert client.get("/api/pharmacies").json() == []
    r = client.post("/api/admin/import/pharmacies?dry_run=false", files=files, headers=admin_headers)
    assert r.json()["created"] == 3 and len(client.get("/api/pharmacies").json()) == 3
    assert client.post("/api/admin/import/pharmacies", files=files).status_code in (401, 403)


def test_admin_upsert_records_source(client, admin_headers):
    with database.SessionLocal() as db:
        seed_meds(db)
        ic.import_pharmacies(db, PHARMACIES)
        mid, pid = db.scalars(select(Medicine.id)).first(), db.scalars(select(Pharmacy.id)).first()
    r = client.post("/api/admin/availability", headers=admin_headers,
                    json={"medicine_id": mid, "pharmacy_id": pid, "availability_status": "in_stock", "source": "звонок"})
    assert r.json()["source"] == "звонок"
    r = client.post("/api/admin/availability", headers=admin_headers,
                    json={"medicine_id": mid, "pharmacy_id": pid, "availability_status": "in_stock"})
    assert "админка" in r.json()["source"]


def test_purge_demo_keeps_real_data_and_requests(client):
    with database.SessionLocal() as db:
        real = Medicine(name="Реальный")
        demo = Medicine(name="Демо", is_demo=True)
        rp, dp = Pharmacy(name="R", region="Бишкек", address="a"), Pharmacy(name="D", region="Бишкек", address="b", is_demo=True)
        db.add_all([real, demo, rp, dp])
        db.flush()
        db.add_all([Inventory(medicine_id=real.id, pharmacy_id=rp.id), Inventory(medicine_id=demo.id, pharmacy_id=dp.id),
                    MedicineRequest(medicine_name="x", requested_quantity=1, region="Бишкек", contact_phone="555123456")])
        db.commit()
        assert seed.purge_demo(db) == {"medicines": 1, "pharmacies": 1, "inventory": 1}
        assert [m.name for m in db.scalars(select(Medicine))] == ["Реальный"]
        assert len(db.scalars(select(Inventory)).all()) == 1 and len(db.scalars(select(MedicineRequest)).all()) == 1
