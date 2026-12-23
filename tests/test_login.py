import asyncio
from datetime import UTC, datetime

import pytest
from sqlmodel import Session

from app.core.security import create_access_token, decode_access_token, hash_password
from app.core.session_store import create_session
from app.modules.users.model import User
from app.modules.users.types import JoinMethod


def add_user(
  session: Session,
  *,
  username: str | None,
  verified: bool = True,
  with_password: bool = True,
  join_method: JoinMethod = JoinMethod.PASSWORD_OAUTH,
) -> User:
  user = User(
    fullname="Alice Smith",
    username=username,
    email=f"{username or 'oauth'}@example.com",
    hashed_password=hash_password("secret-pass") if with_password else None,
    is_verified=verified,
    join_method=join_method,
    created_at=datetime.now(UTC),
    updated_at=datetime.now(UTC),
  )
  session.add(user)
  session.commit()
  session.refresh(user)
  return user


@pytest.fixture
def no_email(monkeypatch):
  async def fake_send(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)


def test_login_ignores_client_scopes(client, session):
  add_user(session, username="alice")
  response = client.post(
    "/api/v1/auth/token",
    data={"username": "alice", "password": "secret-pass", "scopes": "admin"},
  )
  assert response.status_code == 200
  token = response.json()["access_token"]
  assert decode_access_token(token)["scopes"] == ["me"]


def test_login_with_email(client, session):
  user = add_user(session, username="alice")
  response = client.post(
    "/api/v1/auth/token", data={"username": user.email, "password": "secret-pass"}
  )
  assert response.status_code == 200
  assert decode_access_token(response.json()["access_token"])["sub"] == "alice"


def test_login_with_username(client, session):
  add_user(session, username="alice")
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  assert response.status_code == 200


def test_login_with_unknown_email_is_denied(client, session):
  add_user(session, username="alice")
  response = client.post(
    "/api/v1/auth/token",
    data={"username": "nobody@example.com", "password": "secret-pass"},
  )
  assert response.status_code == 401


def test_unverified_login_has_distinct_response(client, session):
  add_user(session, username="alice", verified=False)
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  assert response.status_code == 403
  assert response.json()["detail"] == "email not verified"


def test_unverified_login_with_wrong_password_is_invalid(client, session):
  add_user(session, username="alice", verified=False)
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "wrong"}
  )
  assert response.status_code == 401
  assert response.json()["detail"] == "invalid credentials"


def test_passwordless_account_login_is_denied(client, session):
  add_user(
    session,
    username="alice",
    with_password=False,
    join_method=JoinMethod.GOOGLE_OAUTH,
  )
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  assert response.status_code == 401


def test_me_accepts_token_with_me_scope(client, session, redis):
  user = add_user(session, username="alice")
  sid, _ = asyncio.run(create_session(redis, user.id))
  token = create_access_token({"sub": "alice", "uid": 1, "scopes": ["me"], "sid": sid})
  response = client.get(
    "/api/v1/users/me", headers={"Authorization": f"Bearer {token}"}
  )
  assert response.status_code == 200
  assert response.json()["username"] == "alice"


def test_me_rejects_token_without_required_scope(client, session, redis):
  user = add_user(session, username="alice")
  sid, _ = asyncio.run(create_session(redis, user.id))
  token = create_access_token(
    {"sub": "alice", "uid": 1, "scopes": ["items"], "sid": sid}
  )
  response = client.get(
    "/api/v1/users/me", headers={"Authorization": f"Bearer {token}"}
  )
  assert response.status_code == 401


def test_duplicate_registration_hides_which_field_matches(client, session):
  add_user(session, username="alice")
  response = client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": "alice",
      "email": "other@example.com",
      "password": "secret-pass",
    },
  )
  assert response.status_code == 409
  assert response.json()["detail"] == "email or username already registered"


def test_registration_requires_username(client, session, no_email):
  response = client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "email": "new@example.com",
      "password": "secret-pass",
    },
  )
  assert response.status_code == 422
