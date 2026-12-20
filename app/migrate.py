"""Применяет миграции Alembic к базе из DATABASE_URL.

Запуск: python -m app.migrate (в Docker выполняется перед стартом uvicorn).

Базы, созданные до Alembic через create_all, уже содержат таблицы, но не таблицу alembic_version.
Такую базу не пересоздаём: помечаем начальной ревизией (stamp) и дальше применяем только новые миграции.
"""

import logging
from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import Connection, Engine, inspect

from app.models import Base, UTCDateTime

log = logging.getLogger("app.migrate")

ROOT = Path(__file__).resolve().parent.parent
BASELINE_REVISION = "0001"  # migrations/versions/*_0001_initial_schema.py


def alembic_config(connection: Connection | None = None) -> Config:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    cfg.attributes["configure_logging"] = False
    if connection is not None:
        cfg.attributes["connection"] = connection
    return cfg


def _is_legacy(connection: Connection) -> bool:
    """Таблицы приложения есть, а alembic_version нет: база создана через create_all."""
    tables = set(inspect(connection).get_table_names())
    return "alembic_version" not in tables and bool(tables & set(Base.metadata.tables))


def render_item(type_, obj, autogen_context):  # noqa: ANN001
    """UTCDateTime в файлах миграций пишем как sa.DateTime(timezone=True): миграции не зависят от app.models."""
    if type_ == "type" and isinstance(obj, UTCDateTime):
        return "sa.DateTime(timezone=True)"
    return False


def schema_diff(connection: Connection) -> list:
    """Расхождения между базой и моделями (пустой список, если схема совпадает)."""
    ctx = MigrationContext.configure(connection, opts={"compare_type": True})
    return compare_metadata(ctx, Base.metadata)


def upgrade(engine: Engine | None = None) -> None:
    if engine is None:
        from app.database import engine  # noqa: PLC0415

    with engine.begin() as connection:
        cfg = alembic_config(connection)
        if _is_legacy(connection):
            log.warning("База создана без Alembic: помечаю ревизией %s", BASELINE_REVISION)
            command.stamp(cfg, BASELINE_REVISION)
        command.upgrade(cfg, "head")

        diff = schema_diff(connection)
        if diff:
            # Обычно это старая база, в которую не добавили колонки вручную (см. README, «Обновление существующей базы»)
            log.warning("Схема базы расходится с моделями, нужна миграция: %s", diff)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")
    logging.getLogger("alembic").setLevel(logging.WARNING)
    logging.getLogger("alembic.runtime.migration").setLevel(logging.INFO)  # какие ревизии применены
    upgrade()
    log.info("Миграции применены")


if __name__ == "__main__":
    main()
