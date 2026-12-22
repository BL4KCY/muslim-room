"""trackvote radio: track on air, titles, audio and durations

Revision ID: c4d82e7f1b36
Revises: e809a8c76c0f
Create Date: 2026-12-14 17:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4d82e7f1b36"
down_revision: str | Sequence[str] | None = "e809a8c76c0f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EVENT_COLUMNS = [
  ("now_playing_title", sqlmodel.sql.sqltypes.AutoString()),
  ("now_playing_reciter_name", sqlmodel.sql.sqltypes.AutoString()),
  ("now_playing_audio_url", sqlmodel.sql.sqltypes.AutoString()),
  ("now_playing_duration_seconds", sa.Integer()),
  ("now_playing_started_at", sqlmodel.sql.sqltypes.UTCDateTime()),
  ("now_playing_ends_at", sqlmodel.sql.sqltypes.UTCDateTime()),
]


def upgrade() -> None:
  """Upgrade schema."""
  for name, type_ in EVENT_COLUMNS:
    op.add_column("vote_events", sa.Column(name, type_, nullable=True))
  op.create_index(
    op.f("ix_vote_events_now_playing_ends_at"),
    "vote_events",
    ["now_playing_ends_at"],
    unique=False,
  )
  # Tracks suggested before this change have no audio information: drop them,
  # and forget any "now playing" ids that came without a start time.
  op.execute("DELETE FROM vote_suggestions")
  op.execute(
    "UPDATE vote_events SET now_playing_reciter_id = NULL, "
    "now_playing_moshaf_id = NULL, now_playing_surah_number = NULL"
  )
  op.add_column(
    "vote_suggestions",
    sa.Column("title", sqlmodel.sql.sqltypes.AutoString(), nullable=False),
  )
  op.add_column(
    "vote_suggestions",
    sa.Column("reciter_name", sqlmodel.sql.sqltypes.AutoString(), nullable=False),
  )
  op.add_column(
    "vote_suggestions",
    sa.Column("audio_url", sqlmodel.sql.sqltypes.AutoString(), nullable=False),
  )
  op.add_column(
    "vote_suggestions", sa.Column("duration_seconds", sa.Integer(), nullable=False)
  )


def downgrade() -> None:
  """Downgrade schema."""
  for name in ("duration_seconds", "audio_url", "reciter_name", "title"):
    op.drop_column("vote_suggestions", name)
  op.drop_index(op.f("ix_vote_events_now_playing_ends_at"), table_name="vote_events")
  for name, _ in reversed(EVENT_COLUMNS):
    op.drop_column("vote_events", name)
