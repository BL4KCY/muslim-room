"""add user is_pro and download_count

Revision ID: d4f1a9c2e7b3
Revises: b7e41d2c9a10
Create Date: 2026-12-17 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d4f1a9c2e7b3"
down_revision: str | Sequence[str] | None = "b7e41d2c9a10"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  op.add_column(
    "user",
    sa.Column("is_pro", sa.Boolean(), nullable=False, server_default=sa.false()),
  )
  op.add_column(
    "user",
    sa.Column("download_count", sa.Integer(), nullable=False, server_default="0"),
  )


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_column("user", "download_count")
  op.drop_column("user", "is_pro")
