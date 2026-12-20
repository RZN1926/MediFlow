"""Миграции Alembic: чистая база, база от create_all (до Alembic), откат.

По умолчанию на SQLite. Чтобы проверить на PostgreSQL, задайте TEST_POSTGRES_URL (пустая база, её содержимое удаляется).
"""

import os

import pytest
from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

from app import migrate
from app.database import make_engine
from app.models import Base

@pytest.fixture(params=["sqlite", "postgres"])
def engine(request, tmp_path):
    if request.param == "sqlite":
        url = f"sqlite:///{tmp_path / 'm.db'}"
    else:
        url = os.environ.get("TEST_POSTGRES_URL")
        if not url:
            pytest.skip("TEST_POSTGRES_URL не задан")
    eng = make_engine(url)
    with eng.begin() as conn:
        Base.metadata.drop_all(conn)
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    yield eng
    eng.dispose()

def _head() -> str:
    return ScriptDirectory.from_config(migrate.alembic_config()).get_current_head()

def _current(eng) -> str | None:
    with eng.connect() as conn:
        return conn.execute(text("SELECT version_num FROM alembic_version")).scalar()

def test_single_head():
    heads = ScriptDirectory.from_config(migrate.alembic_config()).get_heads()
    assert len(heads) == 1, f"несколько head-ревизий, нужна merge-миграция: {heads}"

def test_fresh_database(engine):
    migrate.upgrade(engine)
    assert _current(engine) == _head()
    with engine.connect() as conn:
        assert migrate.schema_diff(conn) == []
    migrate.upgrade(engine)  # повторный запуск ничего не ломает
    assert _current(engine) == _head()

def test_legacy_create_all_database_is_stamped(engine):
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO pharmacies (name, region, address, verified, is_demo, created_at) "
                          "VALUES ('А', 'Бишкек', 'ул. 1', false, false, CURRENT_TIMESTAMP)"))
    migrate.upgrade(engine)
    assert _current(engine) == _head()
    with engine.connect() as conn:
        assert migrate.schema_diff(conn) == []
        assert conn.execute(text("SELECT count(*) FROM pharmacies")).scalar() == 1  # данные на месте

def test_downgrade_to_base(engine):
    migrate.upgrade(engine)
    with engine.begin() as conn:
        command.downgrade(migrate.alembic_config(conn), "base")
    tables = set(inspect(engine).get_table_names())
    assert not tables & set(Base.metadata.tables)


def test_legacy_database_without_registration_number_index(engine):
    """Прод: база от create_all, где индекс на medicines.registration_number так и не создали."""
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text("DROP INDEX ix_medicines_registration_number"))
    migrate.upgrade(engine)
    assert _current(engine) == _head()
    with engine.connect() as conn:
        assert migrate.schema_diff(conn) == []
    indexes = {ix["name"] for ix in inspect(engine).get_indexes("medicines")}
    assert "ix_medicines_registration_number" in indexes
