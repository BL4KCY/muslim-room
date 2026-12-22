from fastapi.testclient import TestClient
from sqlmodel import select

from app.app import app
from app.core.config import get_settings

settings = get_settings()


def login(client: TestClient) -> None:
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  assert response.status_code == 200


def register(client: TestClient) -> None:
  response = client.post(
    "/api/v1/auth/register",
    json={
      "fullname": "Alice Smith",
      "username": "alice",
      "email": "alice@example.com",
      "password": "secret-pass",
    },
  )
  assert response.status_code == 200


def _verified_user(session):
  from app.modules.users.model import User

  user = session.exec(select(User)).first()
  user.is_verified = True
  session.add(user)
  session.commit()
  return user


def test_login_sets_httponly_cookies(client, session, no_email):
  register(client)
  _verified_user(session)
  response = client.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  set_cookie = response.headers.get("set-cookie", "")
  assert settings.auth_cookie_name in set_cookie
  assert settings.refresh_cookie_name in set_cookie
  assert "httponly" in set_cookie.lower()
  assert "samesite=lax" in set_cookie.lower()


def test_me_works_with_cookie_only(client, session, no_email):
  register(client)
  _verified_user(session)
  login(client)
  assert client.get("/api/v1/users/me").status_code == 200


def test_refresh_rotates_and_replay_revokes_family(client, session, no_email):
  register(client)
  _verified_user(session)
  login(client)
  old_refresh = client.cookies.get(settings.refresh_cookie_name)
  assert old_refresh

  first = client.post("/api/v1/auth/refresh")
  assert first.status_code == 200
  new_refresh = client.cookies.get(settings.refresh_cookie_name)
  assert new_refresh != old_refresh

  replay_client = TestClient(app)
  replay = replay_client.post(
    "/api/v1/auth/refresh",
    headers={"Cookie": f"{settings.refresh_cookie_name}={old_refresh}"},
  )
  assert replay.status_code == 401
  assert client.get("/api/v1/users/me").status_code == 401


def test_logout_revokes_current_browser_only(client, session, no_email):
  register(client)
  _verified_user(session)
  login(client)

  other = TestClient(app)
  other.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )
  assert other.get("/api/v1/users/me").status_code == 200

  assert client.post("/api/v1/auth/logout").status_code == 200
  assert client.get("/api/v1/users/me").status_code == 401
  assert other.get("/api/v1/users/me").status_code == 200


def test_revoke_all_invalidates_every_session(client, session, no_email):
  register(client)
  _verified_user(session)
  login(client)

  other = TestClient(app)
  other.post(
    "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
  )

  assert client.post("/api/v1/auth/revoke-all").status_code == 200
  assert other.get("/api/v1/users/me").status_code == 401


def test_cross_origin_cookie_post_is_rejected(client, session, no_email):
  register(client)
  _verified_user(session)
  login(client)
  response = client.post(
    "/api/v1/auth/logout", headers={"Origin": "https://evil.example"}
  )
  assert response.status_code == 403
