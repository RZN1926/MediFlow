"""ensure index on medicines.registration_number

Базы, созданные до Alembic, могли остаться без этого индекса (колонку добавляли вручную, см. README).
Индекс создаётся только если его нет, поэтому на новых базах (где его создала 0001) миграция ничего не делает.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-20 15:20:00

"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, Sequence[str], None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ix_medicines_registration_number",
        "medicines",
        ["registration_number"],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    # Ничего не удаляем: индекс входит в начальную схему 0001, и откат до 0001 должен его сохранить.
    pass
