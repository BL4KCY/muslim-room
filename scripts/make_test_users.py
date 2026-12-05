#!/usr/bin/env python3
"""Create verified local users alice, bob and carol for manual testing.

Login needs a verified email, and local email sending is usually not configured.
Run from the project root:
  uv run python -m scripts.make_test_users [--password PASSWORD]
"""

import argparse
import secrets

from sqlmodel import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.database import engine
from app.modules.users.model import User
from app.modules.users.service import get_user_by_username
from app.modules.users.types import JoinMethod

NAMES = ("alice", "bob", "carol")


def main() -> None:
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument("--password", help="default: a random one")
  args = parser.parse_args()
  if get_settings().environment == "production":
    raise SystemExit("refusing to create test users in production")
  password = args.password or secrets.token_urlsafe(9)

  with Session(engine) as session:
    for name in NAMES:
      email = f"{name}@example.com"
      user = get_user_by_username(name, session)
      if user is not None and user.email != email:
        print(f"skipped {name}: a different account already uses this name")
        continue
      if user is None:
        user = User(
          username=name,
          email=email,
          fullname=f"{name.title()} Tester",
          join_method=JoinMethod.PASSWORD_OAUTH,
        )
      user.hashed_password = hash_password(password)
      user.is_verified = True
      session.add(user)
      session.commit()
      print(f"ready: {name}")
  print(f"password for these users: {password}")


if __name__ == "__main__":
  main()
