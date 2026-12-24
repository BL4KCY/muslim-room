"""One person, one account: by password or Google, whatever the capital letters."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.app import app
from app.core.rate_limit import PASSWORD_ATTEMPTS
from app.modules.users.model import User
from app.modules.users.types import JoinMethod
from tests.test_google import DEFAULT_USERINFO, stub_google
from tests.test_login import add_user
from tests.test_password_reset import register
from tests.test_security import API, log_in


def google_login(client, monkeypatch, email):
  stub_google(monkeypatch, {**DEFAULT_USERINFO, "email": email})
  response = client.get(f"{API}/auth/google/callback", follow_redirects=False)
  assert response.status_code == 307


@pytest.fixture
def reset_emails(monkeypatch):
  sent = []

  async def fake_send(username, email, token):
    sent.append((email, token))

  monkeypatch.setattr("app.modules.auth.service.send_password_reset_email", fake_send)
  return sent


@pytest.fixture
def codes(monkeypatch):
  sent = []

  async def fake_send(username, email, code):
    sent.append(code)

  monkeypatch.setattr("app.modules.users.service.send_verification_email", fake_send)
  return sent


@pytest.mark.parametrize("typed", ["alice@example.com", "Alice@Example.COM"])
def test_password_login_ignores_capital_letters(client, session, typed):
  user = add_user(session, username="alice")
  user.email = "ALICE@example.com"
  session.add(user)
  session.commit()
  assert log_in(client, typed).status_code == 200


def test_google_opens_the_password_account(client, session, monkeypatch):
  user = add_user(session, username="alice")
  user.email = "Alice@example.com"
  session.add(user)
  session.commit()

  google_login(client, monkeypatch, "alice@example.com")

  assert client.get(f"{API}/users/me").json()["username"] == "alice"
  assert len(session.exec(select(User)).all()) == 1
  assert log_in(client).status_code == 200  # the password still works


def test_registration_refuses_the_same_email(client, session, codes):
  assert register(client, email="alice@example.com").status_code == 200
  again = register(client, email="Alice@example.com", username="alice2")
  assert again.status_code == 409


def test_database_refuses_the_same_email(session):
  add_user(session, username="alice")
  session.add(
    User(
      fullname="Alice Smith",
      username="alice2",
      email="ALICE@example.com",
      join_method=JoinMethod.GOOGLE_OAUTH,
    )
  )
  with pytest.raises(IntegrityError):
    session.commit()


def test_google_removes_the_password_of_an_unverified_account(
  client, session, codes, monkeypatch
):
  """Someone else may have signed up with this email and be waiting."""
  register(client, email="alice@example.com", password="their-password")
  google_login(client, monkeypatch, "alice@example.com")

  user = session.exec(select(User)).one()
  session.refresh(user)
  assert user.is_verified is True
  assert user.hashed_password is None
  client.cookies.clear()
  assert log_in(client, password="their-password").status_code == 401


def test_google_account_can_get_a_password(client, session, monkeypatch, reset_emails):
  google_login(client, monkeypatch, "alice@example.com")
  client.cookies.clear()
  client.post(f"{API}/auth/forgot-password", json={"email": "Alice@example.com"})
  [(email, token)] = reset_emails
  assert email == "alice@example.com"
  reset = client.post(
    f"{API}/auth/reset-password", json={"token": token, "new_password": "my-password"}
  )
  assert reset.status_code == 200
  assert log_in(client, "alice@example.com", "my-password").status_code == 200


def test_capital_letters_do_not_give_more_attempts(client, session):
  add_user(session, username="alice")
  codes = []
  for i in range(PASSWORD_ATTEMPTS + 1):
    # Another address each time: the limit per address is not what we test.
    other = TestClient(app, client=(f"10.0.0.{i}", 1))
    email = "ALICE@example.com" if i % 2 else "alice@example.com"
    codes.append(log_in(other, email, "wrong").status_code)
  assert codes == [401] * PASSWORD_ATTEMPTS + [429]
