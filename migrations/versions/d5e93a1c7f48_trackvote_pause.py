"""trackvote pause: frozen broadcast and track counter

Revision ID: d5e93a1c7f48
Revises: c4d82e7f1b36
Create Date: 2026-12-14 18:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d5e93a1c7f48"
down_revision: str | Sequence[str] | None = "c4d82e7f1b36"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  op.add_column(
    "vote_events",
    sa.Column(
      "now_playing_paused_at", sqlmodel.sql.sqltypes.UTCDateTime(), nullable=True
    ),
  )
  op.add_column(
    "vote_events",
    sa.Column("now_playing_seq", sa.Integer(), nullable=False, server_default="0"),
  )
  if op.get_bind().dialect.name != "sqlite":  # SQLite can't ALTER COLUMN
    op.alter_column("vote_events", "now_playing_seq", server_default=None)


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_column("vote_events", "now_playing_seq")
  op.drop_column("vote_events", "now_playing_paused_at")
