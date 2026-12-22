import asyncio

import pytest

from app.core.security import create_access_token
from app.core.session_store import create_session
from app.modules.users.model import User
from app.modules.users.service import get_user_by_username
from app.modules.users.types import City, JoinMethod

ME = "/api/v1/users/me"


@pytest.fixture
def headers(session, redis):
  user = User(
    username="alice",
    email="alice@example.com",
    fullname="Alice Smith",
    picture_url="https://example.com/a.png",
    is_verified=True,
    join_method=JoinMethod.PASSWORD_OAUTH,
  )
  session.add(user)
  session.commit()
  sid, _ = asyncio.run(create_session(redis, user.id))
  token = create_access_token(
    {"sub": "alice", "uid": user.id, "scopes": ["me"], "sid": sid}
  )
  return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
  ("extra", "expected"), [({"city": "Berlin"}, City.BERLIN), ({}, City.GLOBAL)]
)
def test_register_stores_city(client, session, no_email, extra, expected):
  response = client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": "alice",
      "email": "alice@example.com",
      "password": "secret-pass",
      **extra,
    },
  )
  assert response.is_success, response.text
  assert get_user_by_username("alice", session).city == expected


def test_update_city_keeps_other_fields(client, headers):
  response = client.patch(ME, json={"city": "Rabat"}, headers=headers)
  assert response.status_code == 200, response.text
  profile = client.get(ME, headers=headers).json()
  assert profile["city"] == "Rabat"
  assert profile["fullname"] == "Alice Smith"
  assert profile["picture_url"] == "https://example.com/a.png"


def test_null_clears_only_the_picture(client, headers):
  body = {"picture_url": None, "city": None, "fullname": None}
  profile = client.patch(ME, json=body, headers=headers).json()
  assert profile["picture_url"] is None
  assert profile["city"] == "Global"
  assert profile["fullname"] == "Alice Smith"


@pytest.mark.parametrize(
  "body", [{"city": "Paris"}, {"email": "x@example.com"}, {"is_verified": False}]
)
def test_update_refuses_other_input(client, headers, body):
  assert client.patch(ME, json=body, headers=headers).status_code == 422


def test_update_requires_login(client):
  assert client.patch(ME, json={"city": "Rabat"}).status_code == 401
