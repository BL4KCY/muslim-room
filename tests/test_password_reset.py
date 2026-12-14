from sqlmodel import select

from app.core.config import get_settings
from app.core.security import verify_password
from app.modules.users.model import User


def register(client, email="alice@example.com", username="alice", password="secret"):
  return client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": username,
      "email": email,
      "password": password,
    },
  )


def _reset_token(redis) -> str:
  prefix = f"{get_settings().redis_prefix}password_reset:"
  keys = [k for k in redis.data if k.startswith(prefix)]
  assert len(keys) == 1
  # key is hash(token); tests capture token by monkeypatching secrets
  return keys[0]


def test_forgot_password_unknown_email_is_generic(client):
  response = client.post(
    "/api/v1/auth/forgot-password", json={"email": "nobody@example.com"}
  )
  assert response.status_code == 200
  assert response.json()["message"] == "If the account exists, a reset code was sent"


def test_password_reset_flow(client, session, redis, monkeypatch):
  async def no_email(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", no_email)

  captured = {}

  async def fake_send(username, email, token):
    captured["username"] = username
    captured["email"] = email
    captured["token"] = token

  monkeypatch.setattr("app.modules.auth.service.send_password_reset_email", fake_send)
  monkeypatch.setattr("secrets.token_urlsafe", lambda n=32: "reset-token")

  register(client)
  # verify user so login works
  user = session.exec(select(User).where(User.email == "alice@example.com")).one()
  user.is_verified = True
  session.add(user)
  session.commit()

  response = client.post(
    "/api/v1/auth/forgot-password", json={"email": "alice@example.com"}
  )
  assert response.status_code == 200
  assert captured["username"] == "alice"
  assert captured["email"] == "alice@example.com"
  assert captured["token"] == "reset-token"
  stored_key = _reset_token(redis)
  assert "reset-token" not in stored_key  # stored hashed, not raw

  reset = client.post(
    "/api/v1/auth/reset-password",
    json={"token": "reset-token", "new_password": "newsecret"},
  )
  assert reset.status_code == 200

  user = session.exec(select(User).where(User.email == "alice@example.com")).one()
  assert verify_password("newsecret", user.hashed_password)
  assert not verify_password("secret", user.hashed_password)

  old_login = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret"}
  )
  assert old_login.status_code == 401
  new_login = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "newsecret"}
  )
  assert new_login.status_code == 200


def test_reset_token_is_single_use(client, session, redis, monkeypatch):
  async def no_email(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", no_email)
  monkeypatch.setattr("app.modules.auth.service.send_password_reset_email", no_email)
  monkeypatch.setattr("secrets.token_urlsafe", lambda n=32: "reset-token")
  register(client)
  client.post("/api/v1/auth/forgot-password", json={"email": "alice@example.com"})

  ok = client.post(
    "/api/v1/auth/reset-password",
    json={"token": "reset-token", "new_password": "newsecret"},
  )
  assert ok.status_code == 200
  replay = client.post(
    "/api/v1/auth/reset-password",
    json={"token": "reset-token", "new_password": "other"},
  )
  assert replay.status_code == 400
  assert replay.json()["detail"] == "invalid or expired reset token"


def test_forgot_password_sends_only_once_until_expiry(client, monkeypatch):
  async def no_email(*args, **kwargs):
    return None

  monkeypatch.setattr("app.modules.users.service.send_verification_email", no_email)

  sent = []

  async def fake_send(username, email, token):
    sent.append(token)

  monkeypatch.setattr("app.modules.auth.service.send_password_reset_email", fake_send)
  monkeypatch.setattr("secrets.token_urlsafe", lambda n=32: f"reset-token-{len(sent)}")

  register(client)
  client.post("/api/v1/auth/forgot-password", json={"email": "alice@example.com"})
  client.post("/api/v1/auth/forgot-password", json={"email": "alice@example.com"})
  assert sent == ["reset-token-0"]


def test_invalid_reset_token_rejected(client):
  response = client.post(
    "/api/v1/auth/reset-password",
    json={"token": "nope", "new_password": "newsecret"},
  )
  assert response.status_code == 400


def test_reset_password_page_renders_token(client):
  response = client.get("/api/v1/auth/reset-password?token=abc123")
  assert response.status_code == 200
  assert "Reset password" in response.text
  assert "abc123" in response.text
