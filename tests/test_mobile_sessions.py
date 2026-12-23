"""Mobile sessions: the refresh token is in the response body, never in a cookie."""

import pytest

from tests.test_login import add_user

AUTH = "/api/v1/auth"
LOGIN = {"username": "alice", "password": "secret-pass"}


@pytest.fixture
def tokens(client, session) -> dict[str, str]:
  add_user(session, username="alice")
  response = client.post(f"{AUTH}/mobile/token", data=LOGIN)
  assert response.status_code == 200, response.text
  assert not response.cookies
  return response.json()


def renew(client, refresh_token):
  return client.post(f"{AUTH}/mobile/refresh", json={"refresh_token": refresh_token})


def me(client, tokens) -> int:
  headers = {"Authorization": f"Bearer {tokens['access_token']}"}
  return client.get("/api/v1/users/me", headers=headers).status_code


def test_refresh_token_gives_new_working_tokens(client, tokens):
  assert me(client, tokens) == 200
  response = renew(client, tokens["refresh_token"])
  assert response.status_code == 200
  assert not response.cookies
  new = response.json()
  assert new["refresh_token"] != tokens["refresh_token"]
  assert me(client, new) == 200
  assert renew(client, new["refresh_token"]).status_code == 200


def test_used_refresh_token_ends_the_session(client, tokens):
  new = renew(client, tokens["refresh_token"]).json()
  assert renew(client, tokens["refresh_token"]).status_code == 401
  assert me(client, new) == 401
  assert renew(client, new["refresh_token"]).status_code == 401


def test_logout_ends_the_refresh_token(client, tokens):
  headers = {"Authorization": f"Bearer {tokens['access_token']}"}
  assert client.post(f"{AUTH}/logout", headers=headers).status_code == 200
  assert renew(client, tokens["refresh_token"]).status_code == 401


def test_unknown_refresh_token_is_refused(client):
  assert renew(client, "nope").status_code == 401


def test_mobile_login_checks_the_password(client, session):
  add_user(session, username="alice")
  response = client.post(
    f"{AUTH}/mobile/token", data={**LOGIN, "password": "wrong-one"}
  )
  assert response.status_code == 401
  # The app logs out only for a rejected session, which it knows by this header.
  assert "WWW-Authenticate" not in response.headers


def test_rejected_session_is_recognisable(client):
  for headers in ({}, {"Authorization": "Bearer expired"}):
    response = client.get("/api/v1/users/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_website_never_sees_a_refresh_token_in_a_response(client, session):
  add_user(session, username="alice")
  for path, form in (("token", LOGIN), ("refresh", None)):
    response = client.post(f"{AUTH}/{path}", data=form)
    assert response.status_code == 200
    assert set(response.json()) == {"access_token", "token_type"}
    assert "mr_refresh" in response.cookies


def test_a_cookie_cannot_be_used_on_the_mobile_route(client, session):
  add_user(session, username="alice")
  client.post(f"{AUTH}/token", data=LOGIN)
  assert client.post(f"{AUTH}/mobile/refresh", json={}).status_code == 422
