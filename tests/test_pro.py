import asyncio
from datetime import UTC, datetime, timedelta

import pytest

from app.core.security import create_access_token
from app.core.session_store import create_session
from app.modules.users.model import User
from app.modules.users.types import JoinMethod

ME = "/api/v1/users/me"
PRO = f"{ME}/pro"
DOWNLOADS = f"{ME}/downloads"


@pytest.fixture
def user(session) -> User:
  user = User(
    username="alice",
    email="alice@example.com",
    fullname="Alice Smith",
    is_verified=True,
    join_method=JoinMethod.PASSWORD_OAUTH,
  )
  session.add(user)
  session.commit()
  return user


@pytest.fixture
def headers(user, redis):
  sid, _ = asyncio.run(create_session(redis, user.id))
  token = create_access_token(
    {"sub": "alice", "uid": user.id, "scopes": ["me"], "sid": sid}
  )
  return {"Authorization": f"Bearer {token}"}


def activate(client, headers, plan):
  return client.post(PRO, json={"plan": plan}, headers=headers)


def length(profile) -> timedelta:
  start, end = (
    datetime.fromisoformat(profile[key]) for key in ("pro_started_at", "pro_ends_at")
  )
  return end - start


@pytest.mark.parametrize(("plan", "days"), [("monthly", 30), ("yearly", 365)])
def test_activate_sets_dates(client, headers, plan, days):
  profile = activate(client, headers, plan).json()
  assert profile["is_pro"] is True
  assert length(profile) == timedelta(days=days)


def test_renewing_adds_time(client, headers):
  activate(client, headers, "monthly")
  profile = activate(client, headers, "monthly").json()
  assert length(profile) == timedelta(days=60)


def test_lifetime_has_no_end_and_cannot_be_shortened(client, headers):
  activate(client, headers, "monthly")
  profile = activate(client, headers, "lifetime").json()
  assert profile["is_pro"] is True
  assert profile["pro_ends_at"] is None
  assert activate(client, headers, "monthly").status_code == 409


def test_cancel_returns_to_free(client, headers):
  activate(client, headers, "yearly")
  profile = client.delete(PRO, headers=headers).json()
  assert profile["is_pro"] is False
  assert profile["pro_started_at"] is None
  assert profile["pro_ends_at"] is None


def test_expired_pro_is_treated_as_free(client, session, user, headers):
  user.is_pro = True
  user.pro_started_at = datetime.now(UTC) - timedelta(days=31)
  user.pro_ends_at = datetime.now(UTC) - timedelta(days=1)
  user.download_count = 3
  session.add(user)
  session.commit()

  assert client.get(ME, headers=headers).json()["is_pro"] is False
  assert client.post(DOWNLOADS, headers=headers).status_code == 403

  profile = activate(client, headers, "monthly").json()
  assert length(profile) == timedelta(days=30)
  assert client.post(DOWNLOADS, headers=headers).json()["remaining"] is None


def test_pro_requires_login(client):
  assert client.post(PRO, json={"plan": "monthly"}).status_code == 401
  assert client.delete(PRO).status_code == 401


def test_unknown_plan_is_refused(client, headers):
  assert activate(client, headers, "weekly").status_code == 422
