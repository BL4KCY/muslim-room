from sqlmodel import select

from app.modules.users.model import User


def register(client, email="alice@example.com", username="alice"):
  return client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": username,
      "email": email,
      "password": "secret",
    },
  )


def test_resend_verification_sends_new_code(client, session, redis, monkeypatch):
  codes = []

  async def fake_send(user_id, username, email, code):
    codes.append(code)

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)
  monkeypatch.setattr(
    "app.modules.users.service.generate_verification_code",
    lambda: "11111111" if len(codes) == 0 else "22222222",
  )

  register(client)
  r = client.post(
    "/api/v1/auth/resend-verification", json={"email": "alice@example.com"}
  )
  assert r.status_code == 200
  assert codes == ["11111111", "22222222"]


def test_resend_verification_unknown_email_is_generic(client):
  r = client.post(
    "/api/v1/auth/resend-verification", json={"email": "nobody@example.com"}
  )
  assert r.status_code == 200
  assert "message" in r.json()


def test_resend_verification_verified_user_no_send(client, session, redis, monkeypatch):
  sent = []

  async def fake_send(*args, **kwargs):
    sent.append(True)

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)
  register(client)
  sent.clear()
  user = session.exec(select(User).where(User.email == "alice@example.com")).one()
  user.is_verified = True
  session.add(user)
  session.commit()

  r = client.post(
    "/api/v1/auth/resend-verification", json={"email": "alice@example.com"}
  )
  assert r.status_code == 200
  assert sent == []
