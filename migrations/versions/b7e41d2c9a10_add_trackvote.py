"""add trackvote

Revision ID: b7e41d2c9a10
Revises: a3b86dee9c78
Create Date: 2026-12-12 17:30:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "b7e41d2c9a10"
down_revision: str | Sequence[str] | None = "a3b86dee9c78"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  op.create_table(
    "vote_events",
    sa.Column("id", sa.Integer(), nullable=False),
    sa.Column("owner_id", sa.Integer(), nullable=False),
    sa.Column("name", sqlmodel.sql.sqltypes.AutoString(length=100), nullable=False),
    # The "visibility" type already exists: playlists created it.
    sa.Column(
      "visibility",
      postgresql.ENUM("PUBLIC", "PRIVATE", name="visibility", create_type=False),
      nullable=False,
    ),
    sa.Column(
      "vote_license", sa.Enum("EVERYONE", "INVITED", name="votelicense"), nullable=False
    ),
    sa.Column("version", sa.Integer(), nullable=False),
    sa.Column("now_playing_reciter_id", sa.Integer(), nullable=True),
    sa.Column("now_playing_moshaf_id", sa.Integer(), nullable=True),
    sa.Column("now_playing_surah_number", sa.Integer(), nullable=True),
    sa.Column("created_at", sqlmodel.sql.sqltypes.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(["owner_id"], ["user.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_index(
    op.f("ix_vote_events_owner_id"), "vote_events", ["owner_id"], unique=False
  )
  op.create_table(
    "vote_event_invites",
    sa.Column("event_id", sa.Integer(), nullable=False),
    sa.Column("user_id", sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(["event_id"], ["vote_events.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("event_id", "user_id"),
  )
  op.create_index(
    op.f("ix_vote_event_invites_user_id"),
    "vote_event_invites",
    ["user_id"],
    unique=False,
  )
  op.create_table(
    "vote_suggestions",
    sa.Column("id", sa.Integer(), nullable=False),
    sa.Column("event_id", sa.Integer(), nullable=False),
    sa.Column("reciter_id", sa.Integer(), nullable=False),
    sa.Column("moshaf_id", sa.Integer(), nullable=False),
    sa.Column("surah_number", sa.Integer(), nullable=False),
    sa.Column("suggested_by", sa.Integer(), nullable=True),
    sa.Column("created_at", sqlmodel.sql.sqltypes.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(["event_id"], ["vote_events.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(["suggested_by"], ["user.id"], ondelete="SET NULL"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint(
      "event_id",
      "reciter_id",
      "moshaf_id",
      "surah_number",
      name="uq_vote_suggestions_track",
    ),
  )
  op.create_index(
    op.f("ix_vote_suggestions_event_id"), "vote_suggestions", ["event_id"], unique=False
  )
  op.create_table(
    "vote_votes",
    sa.Column("event_id", sa.Integer(), nullable=False),
    sa.Column("user_id", sa.Integer(), nullable=False),
    sa.Column("suggestion_id", sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(["event_id"], ["vote_events.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(
      ["suggestion_id"], ["vote_suggestions.id"], ondelete="CASCADE"
    ),
    sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("event_id", "user_id"),
  )
  op.create_index(
    op.f("ix_vote_votes_suggestion_id"), "vote_votes", ["suggestion_id"], unique=False
  )
  op.create_index(
    op.f("ix_vote_votes_user_id"), "vote_votes", ["user_id"], unique=False
  )


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_index(op.f("ix_vote_votes_user_id"), table_name="vote_votes")
  op.drop_index(op.f("ix_vote_votes_suggestion_id"), table_name="vote_votes")
  op.drop_table("vote_votes")
  op.drop_index(op.f("ix_vote_suggestions_event_id"), table_name="vote_suggestions")
  op.drop_table("vote_suggestions")
  op.drop_index(op.f("ix_vote_event_invites_user_id"), table_name="vote_event_invites")
  op.drop_table("vote_event_invites")
  op.drop_index(op.f("ix_vote_events_owner_id"), table_name="vote_events")
  op.drop_table("vote_events")
  # create_table() created this enum implicitly; drop_table() keeps it.
  # "visibility" stays: the playlists migration owns it.
  op.execute("DROP TYPE IF EXISTS votelicense")
