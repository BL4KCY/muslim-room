"""merge pro dates and vote event title heads

Revision ID: 5efde88fcef3
Revises: 5c243c1debd4, fe7a88cfa59b
Create Date: 2026-12-22 16:37:42.594370

"""

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "5efde88fcef3"
down_revision: str | Sequence[str] | None = ("5c243c1debd4", "fe7a88cfa59b")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  pass


def downgrade() -> None:
  """Downgrade schema."""
  pass
