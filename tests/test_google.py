from datetime import UTC, datetime

from authlib.integrations.base_client.errors import MismatchingStateError
from sqlmodel import Session, select
from starlette.responses import RedirectResponse

from app.core.config import get_settings
from app.core.oauth import oauth
from app.core.security import decode_access_token
from app.modules.users.model import User
from app.modules.users.types import JoinMethod

DEFAULT_USERINFO = {
  "email": "new@example.com",
  "email_verified": True,
  "given_name": "Alice",
  "family_name": "Smith",
  "picture": "https://example.com/a.png",
}


def stub_google(monkeypatch, userinfo=None, error=None):
  async def fake(request):
    if error:
      raise error
    return {"userinfo": DEFAULT_USERINFO if userinfo is None else userinfo}

  monkeypatch.setattr(oauth.google, "authorize_access_token", fake)


def add_password_user(session: Session) -> None:
  session.add(
    User(
      fullname="Alice Smith",
      username="alice",
      email="new@example.com",
      hashed_password="hash",
      is_verified=True,
      join_method=JoinMethod.PASSWORD_OAUTH,
      created_at=datetime.now(UTC),
      updated_at=datetime.now(UTC),
    )
  )
  session.commit()


def test_new_google_user_gets_usable_token(client, session, monkeypatch):
  stub_google(monkeypatch)
  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 307
  assert response.headers["location"] == get_settings().google_post_login_redirect
  token = client.cookies.get(get_settings().auth_cookie_name)
  assert token
  user = session.exec(select(User)).one()
  assert user.username == "new"
  assert user.is_verified is True
  assert decode_access_token(token)["sub"] == user.username

  me = client.get("/api/v1/users/me")
  assert me.status_code == 200


def test_google_username_collision_gets_suffix(client, session, monkeypatch):
  session.add(
    User(
      fullname="Alice Smith",
      username="alice",
      email="taken@example.com",
      hashed_password="hash",
      is_verified=True,
      join_method=JoinMethod.PASSWORD_OAUTH,
      created_at=datetime.now(UTC),
      updated_at=datetime.now(UTC),
    )
  )
  session.commit()
  stub_google(monkeypatch, {**DEFAULT_USERINFO, "email": "alice@example.com"})

  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 307
  users = session.exec(select(User)).all()
  assert {user.username for user in users} == {"alice", "alice1"}


def test_google_login_with_existing_email_signs_in(client, session, monkeypatch):
  add_password_user(session)
  stub_google(monkeypatch)
  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 307
  assert len(session.exec(select(User)).all()) == 1
  assert client.get("/api/v1/users/me").status_code == 200


def test_second_google_login_reuses_account(client, session, monkeypatch):
  stub_google(monkeypatch)
  first = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  second = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert first.status_code == 307
  assert second.status_code == 307
  assert len(session.exec(select(User)).all()) == 1
  assert client.get("/api/v1/users/me").status_code == 200


def test_google_login_requires_verified_email(client, session, monkeypatch):
  stub_google(monkeypatch, {**DEFAULT_USERINFO, "email_verified": False})
  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 400
  assert session.exec(select(User)).first() is None


def test_google_login_accepts_single_name(client, session, monkeypatch):
  userinfo = {k: v for k, v in DEFAULT_USERINFO.items() if k != "family_name"}
  stub_google(monkeypatch, userinfo)
  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 307
  assert session.exec(select(User)).one().fullname == "Alice"


def test_google_state_mismatch_is_rejected(client, session, monkeypatch):
  stub_google(monkeypatch, error=MismatchingStateError())
  response = client.get("/api/v1/auth/google/callback", follow_redirects=False)
  assert response.status_code == 400


def stub_google_redirect(monkeypatch):
  async def fake(request, redirect_uri):
    return RedirectResponse("https://accounts.google.com/", status_code=302)

  monkeypatch.setattr(oauth.google, "authorize_redirect", fake)


def google_round_trip(client, redirect_to):
  client.get(
    "/api/v1/auth/google",
    params={"redirect_to": redirect_to},
    follow_redirects=False,
  )
  return client.get("/api/v1/auth/google/callback", follow_redirects=False)


def test_google_app_login_returns_token_to_app(client, monkeypatch):
  stub_google(monkeypatch)
  stub_google_redirect(monkeypatch)
  response = google_round_trip(client, "quranroom://auth/google")
  target, token = response.headers["location"].split("#access_token=")
  assert target == "quranroom://auth/google"
  assert decode_access_token(token)["sub"] == "new"


def test_google_login_ignores_unlisted_redirect(client, monkeypatch):
  stub_google(monkeypatch)
  stub_google_redirect(monkeypatch)
  response = google_round_trip(client, "https://evil.example.com/auth/google")
  assert response.headers["location"] == get_settings().google_post_login_redirect
