"""add user pro start and end dates

Revision ID: 5c243c1debd4
Revises: d4f1a9c2e7b3
Create Date: 2026-12-22 16:16:36.233539

"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "5c243c1debd4"
down_revision: str | Sequence[str] | None = "d4f1a9c2e7b3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  op.add_column(
    "user",
    sa.Column("pro_started_at", sqlmodel.sql.sqltypes.UTCDateTime(), nullable=True),
  )
  op.add_column(
    "user",
    sa.Column("pro_ends_at", sqlmodel.sql.sqltypes.UTCDateTime(), nullable=True),
  )


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_column("user", "pro_ends_at")
  op.drop_column("user", "pro_started_at")
