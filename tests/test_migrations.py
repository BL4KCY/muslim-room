import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def alembic_sql(*args: str) -> str:
  result = subprocess.run(
    [sys.executable, "-m", "alembic", *args, "--sql"],
    cwd=ROOT,
    capture_output=True,
    text=True,
  )
  assert result.returncode == 0, result.stderr
  return result.stdout


def test_upgrade_creates_enum_type():
  assert "CREATE TYPE joinmethod AS ENUM" in alembic_sql("upgrade", "head")


def test_downgrade_drops_enum_type():
  sql = alembic_sql("downgrade", "cc233247e582:base")
  assert 'DROP TABLE "user"' in sql
  assert "DROP TYPE IF EXISTS joinmethod" in sql
