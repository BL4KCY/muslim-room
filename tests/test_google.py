from base64 import urlsafe_b64encode
from datetime import UTC, datetime
from hashlib import sha256
from urllib.parse import parse_qsl

import pytest
from authlib.integrations.base_client.errors import MismatchingStateError, OAuthError
from fastapi.responses import RedirectResponse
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


# --------------------------------------------------------------- mobile app

AUTH = "/api/v1/auth/google"
APP_LINK = "quranroom://auth/google"
VERIFIER = "v" * 64
CHALLENGE = urlsafe_b64encode(sha256(VERIFIER.encode()).digest()).decode().rstrip("=")


@pytest.fixture
def mobile(client, monkeypatch):
  """A client that has started a Google login from the mobile app."""

  async def to_google(request, redirect_uri):
    return RedirectResponse("https://accounts.google.com/")

  monkeypatch.setattr(oauth.google, "authorize_redirect", to_google)
  # The session cookie is HTTPS-only unless DEBUG is on.
  client.base_url = "https://testserver"
  start_mobile(client)
  return client


def start_mobile(client):
  params = {"redirect_to": APP_LINK, "code_challenge": CHALLENGE}
  response = client.get(AUTH, params=params, follow_redirects=False)
  assert response.status_code == 307, response.text


def finish(client) -> dict[str, str]:
  """Google sends the user back; returns the parameters of the app link."""
  response = client.get(f"{AUTH}/callback", follow_redirects=False)
  assert response.status_code == 303, response.text
  link, _, query = response.headers["location"].partition("?")
  assert link == APP_LINK
  assert get_settings().auth_cookie_name not in response.cookies
  return dict(parse_qsl(query))


def exchange(client, code, verifier=VERIFIER):
  body = {"code": code, "code_verifier": verifier}
  return client.post(f"{AUTH}/exchange", json=body)


def test_mobile_login_returns_a_code_that_works_once(mobile, session, monkeypatch):
  stub_google(monkeypatch)
  link = finish(mobile)
  assert list(link) == ["code"]

  response = exchange(mobile, link["code"])
  assert response.status_code == 200, response.text
  headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
  me = mobile.get("/api/v1/users/me", headers=headers)
  assert me.json()["email"] == "new@example.com"
  renewal = {"refresh_token": response.json()["refresh_token"]}
  assert mobile.post("/api/v1/auth/mobile/refresh", json=renewal).status_code == 200

  assert exchange(mobile, link["code"]).status_code == 400


def test_mobile_code_needs_the_right_secret(mobile, monkeypatch):
  stub_google(monkeypatch)
  code = finish(mobile)["code"]
  assert exchange(mobile, code, "w" * 64).status_code == 400
  # The failed try used the code up.
  assert exchange(mobile, code).status_code == 400


def test_mobile_code_expires_and_is_stored_hashed(mobile, redis, monkeypatch):
  stub_google(monkeypatch)
  saved = {}
  real_set = redis.set

  async def spy(key, value, ex=None):
    saved[key] = ex
    await real_set(key, value, ex)

  monkeypatch.setattr(redis, "set", spy)
  code = finish(mobile)["code"]
  key = next(key for key in saved if "google_login_code" in key)
  assert saved[key] == 60
  assert code not in key
  redis.data.pop(key)  # what Redis does after 60 seconds
  assert exchange(mobile, code).status_code == 400


def test_mobile_gets_an_error_link_when_login_is_cancelled(mobile, monkeypatch):
  stub_google(monkeypatch, error=OAuthError("access_denied"))
  assert finish(mobile) == {"oauth_error": "Google sign-in could not be completed"}


def test_website_login_after_an_unfinished_mobile_login(mobile, monkeypatch):
  stub_google(monkeypatch)
  mobile.get(AUTH, follow_redirects=False)
  response = mobile.get(f"{AUTH}/callback", follow_redirects=False)
  assert response.headers["location"] == get_settings().google_post_login_redirect
  assert get_settings().auth_cookie_name in response.cookies


@pytest.mark.parametrize(
  "params",
  [
    {"redirect_to": "https://evil.example", "code_challenge": CHALLENGE},
    {"redirect_to": f"{APP_LINK}.evil", "code_challenge": CHALLENGE},
    {"redirect_to": APP_LINK},
    {"code_challenge": CHALLENGE},
  ],
)
def test_other_redirects_are_refused(client, params):
  assert client.get(AUTH, params=params, follow_redirects=False).status_code == 400


# -------------------------------------------------------------------- names


@pytest.mark.parametrize(
  ("given", "family", "expected"),
  [
    ("زياد", "الهاشمي", "زياد الهاشمي"),
    ("José", "García", "José García"),
    ("A", "B", "A B"),
    ("Alice  Marie", None, "Alice Marie"),
    ("", "", "newbie"),
    ("Alice 🎵", "", "newbie"),
  ],
)
def test_any_google_name_can_sign_up(
  client, session, monkeypatch, given, family, expected
):
  names = {"given_name": given, "family_name": family, "email": "newbie@example.com"}
  stub_google(monkeypatch, {**DEFAULT_USERINFO, **names})
  response = client.get(f"{AUTH}/callback", follow_redirects=False)
  assert response.status_code == 307
  assert session.exec(select(User)).one().fullname == expected


def test_long_numeric_email_without_a_name_can_sign_up(client, session, monkeypatch):
  email = f"{'1' * 30}@example.com"
  stub_google(monkeypatch, {"email": email, "email_verified": True})
  response = client.get(f"{AUTH}/callback", follow_redirects=False)
  assert response.status_code == 307
  user = session.exec(select(User)).one()
  assert user.username == "u" + "1" * 19
  assert user.fullname == "New User"
