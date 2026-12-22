import pytest
from sqlmodel import select

from app.core.config import get_settings
from app.modules.users.model import User
from app.modules.users.service import verification_code_key


@pytest.fixture
def fixed_code(monkeypatch):
  monkeypatch.setattr(
    "app.modules.users.service.generate_verification_code", lambda: "12345678"
  )


@pytest.fixture
def no_email(monkeypatch):
  async def fake_send(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)


def register(client, email="verify@example.com", username="verifier"):
  return client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": username,
      "email": email,
      "password": "secret-pass",
    },
  )


def test_verification_code_is_hashed_at_rest(
  client, session, redis, fixed_code, no_email
):
  response = register(client)
  assert response.status_code == 200
  user_id = response.json()["user_id"]
  stored = redis.data[verification_code_key(user_id)]
  assert stored != "12345678"
  assert len(stored) == 64


def test_verify_is_single_use(client, session, redis, fixed_code, no_email):
  user_id = register(client).json()["user_id"]
  body = {"code": "12345678"}
  assert client.post(f"/api/v1/users/{user_id}/verify", json=body).status_code == 200
  assert session.get(User, user_id).is_verified is True
  assert verification_code_key(user_id) not in redis.data

  replay = client.post(f"/api/v1/users/{user_id}/verify", json=body)
  assert replay.status_code == 400


def test_verify_link_get_endpoint(client, session, fixed_code, no_email):
  user_id = register(client, email="link@example.com", username="linkuser").json()[
    "user_id"
  ]
  response = client.get(f"/api/v1/users/{user_id}/verify?code=12345678")
  assert response.status_code == 200
  assert "Email verified" in response.text
  assert session.get(User, user_id).is_verified is True


def test_wrong_code_is_rejected(client, session, fixed_code, no_email):
  user_id = register(client).json()["user_id"]
  response = client.post(f"/api/v1/users/{user_id}/verify", json={"code": "87654321"})
  assert response.status_code == 400
  assert session.get(User, user_id).is_verified is False


def test_email_failure_rolls_back_user(client, session, redis, fixed_code, monkeypatch):
  async def fail_send(*args, **kwargs):
    raise RuntimeError("provider down")

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fail_send)
  response = register(client)
  assert response.status_code == 500
  assert session.exec(select(User)).first() is None
  prefix = get_settings().redis_prefix
  assert not any(key.startswith(prefix) for key in redis.data)


def test_login_is_rate_limited(client):
  codes = []
  for _ in range(6):
    response = client.post(
      "/api/v1/auth/token", data={"username": "nobody", "password": "secret-pass"}
    )
    codes.append(response.status_code)
  assert codes == [401, 401, 401, 401, 401, 429]
