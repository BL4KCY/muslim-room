"""Regression tests for the holes listed in SECURITY.md."""

import json
import logging
import re
import time
from io import StringIO

import pytest
from fastapi.testclient import TestClient
from sqlmodel import select
from starlette.websockets import WebSocketDisconnect

from app.app import app
from app.core.action_log import (
  HideQueryString,
  HideSocketNoise,
  TerminalFormatter,
  log_action,
  setup_action_log,
)
from app.core.action_log import logger as action_logger
from app.core.rate_limit import PASSWORD_ATTEMPTS
from app.modules.realtime import service as realtime
from app.modules.users.model import User
from tests.test_login import add_user

API = "/api/v1"
PASSWORD = "secret-pass"
PHONE = {"X-Platform": "android", "X-Device": "phone-1", "X-App-Version": "1.2.0"}


@pytest.fixture
def actions():
  """The action log entries written during the test."""
  entries: list[dict] = []

  class Collect(logging.Handler):
    def emit(self, record):
      entry = json.loads(record.getMessage())
      # Logged by a background task, so it could land after the tested request.
      if entry["action"] != "ws.subscribed":
        entries.append(entry)

  handler = Collect()
  action_logger.addHandler(handler)
  yield entries
  action_logger.removeHandler(handler)


def log_in(client, username="alice", password=PASSWORD):
  return client.post(
    f"{API}/auth/token", data={"username": username, "password": password}
  )


@pytest.fixture
def bearer(client, session) -> dict[str, str]:
  """Headers of a logged in client that keeps no cookies, like the mobile app."""
  add_user(session, username="alice")
  token = log_in(client).json()["access_token"]
  client.cookies.clear()
  return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def sockets(client, redis):
  app.dependency_overrides[realtime.get_session_redis] = lambda: redis
  return client


def auth_message(bearer, **extra):
  return {"type": "auth", "token": bearer["Authorization"].split()[1], **extra}


# ------------------------------------------------------------------ accounts


def test_client_cannot_choose_how_it_registers(client, session, no_email):
  body = {"fullname": "Mallory Smith", "username": "mallory", "email": "m@example.com"}
  url = f"{API}/auth/register?join_by=google"
  assert client.post(url, json={**body, "password": None}).status_code == 422
  assert session.exec(select(User)).first() is None

  assert client.post(url, json={**body, "password": PASSWORD}).status_code == 200
  user = session.exec(select(User)).one()
  assert user.is_verified is False
  assert user.join_method == "password"


@pytest.mark.parametrize("password", ["a", "1234567", "x" * 129])
def test_password_length_is_enforced(client, bearer, no_email, password):
  register = client.post(
    f"{API}/auth/register",
    json={
      "fullname": "Bob Smith",
      "username": "bobby",
      "email": "bob@example.com",
      "password": password,
    },
  )
  change = client.post(
    f"{API}/users/me/password",
    json={"old_password": PASSWORD, "new_password": password},
    headers=bearer,
  )
  reset = client.post(
    f"{API}/auth/reset-password", json={"token": "t", "new_password": password}
  )
  assert [r.status_code for r in (register, change, reset)] == [422, 422, 422]


def test_logout_ends_a_bearer_session(client, bearer):
  assert client.get(f"{API}/users/me", headers=bearer).status_code == 200
  assert client.post(f"{API}/auth/logout", headers=bearer).status_code == 200
  assert client.get(f"{API}/users/me", headers=bearer).status_code == 401


# --------------------------------------------------------------- brute force


@pytest.mark.parametrize("username", ["alice", "nobody"])
def test_changing_ip_does_not_give_more_guesses(client, session, username):
  add_user(session, username="alice")
  codes = [
    log_in(TestClient(app, client=(f"10.0.0.{i}", 1)), username, "wrong").status_code
    for i in range(PASSWORD_ATTEMPTS + 1)
  ]
  # The same answers for an unknown account: the limit reveals nothing.
  assert codes == [401] * PASSWORD_ATTEMPTS + [429]


def test_a_good_login_resets_the_counter(client, session):
  add_user(session, username="alice")
  for i in range(PASSWORD_ATTEMPTS + 5):
    other = TestClient(app, client=(f"10.0.0.{i}", 1))
    password = PASSWORD if i % 5 == 4 else "wrong"
    assert log_in(other, password=password).status_code != 429


def test_requests_are_limited_per_user(client, bearer, monkeypatch):
  monkeypatch.setattr("app.core.rate_limit.USER_REQUESTS_PER_MINUTE", 3)
  codes = [client.get(f"{API}/trackvote", headers=bearer).status_code for _ in "1234"]
  assert codes == [200, 200, 200, 429]


# ----------------------------------------------------------------- websocket


def test_socket_accepts_a_live_session(sockets, bearer):
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer))
    assert ws.receive_json()["type"] == "authenticated"
    ws.send_json({"type": "heartbeat"})
    assert ws.receive_json() == {"type": "heartbeat_ack"}


def test_socket_refuses_a_revoked_token(sockets, bearer):
  sockets.post(f"{API}/auth/revoke-all", headers=bearer)
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer))
    assert ws.receive_json() == {"type": "error", "detail": "session ended"}
    with pytest.raises(WebSocketDisconnect) as closed:
      ws.receive_json()
  assert closed.value.code == 1008


def test_open_socket_closes_when_the_session_is_revoked(sockets, bearer, monkeypatch):
  monkeypatch.setattr(realtime, "SESSION_CHECK_SECONDS", 0.05)
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer))
    assert ws.receive_json()["type"] == "authenticated"
    sockets.post(f"{API}/auth/logout", headers=bearer)
    # The client stays silent: the server must close on its own.
    assert ws.receive_json() == {"type": "error", "detail": "session ended"}


def test_open_socket_closes_when_the_token_expires(sockets, bearer, monkeypatch):
  real = realtime.decode_access_token
  monkeypatch.setattr(
    realtime,
    "decode_access_token",
    lambda token: {**real(token), "exp": int(time.time()) + 1},
  )
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer))
    assert ws.receive_json()["type"] == "authenticated"
    assert ws.receive_json() == {"type": "error", "detail": "token expired"}


def test_socket_flood_is_cut(sockets, bearer, monkeypatch):
  monkeypatch.setattr(realtime, "MAX_MESSAGES", 2)
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer))
    ws.receive_json()
    for _ in range(3):
      ws.send_json({"type": "heartbeat"})
    answers = [ws.receive_json()["type"] for _ in range(3)]
  assert answers == ["heartbeat_ack", "heartbeat_ack", "error"]


# ---------------------------------------------------------------------- logs


def test_every_request_is_logged_with_its_client(client, bearer, session, actions):
  response = client.get(
    f"{API}/users/me", headers={**bearer, **PHONE, "X-Request-Id": "req-1"}
  )
  assert response.headers["X-Request-Id"] == "req-1"
  entry = actions[-1]
  assert entry["action"] == "my_profile"
  assert entry["path"] == f"{API}/users/me"
  assert (entry["status"], entry["method"]) == (200, "GET")
  assert entry["user_id"] == session.exec(select(User)).one().id
  assert entry["platform"] == "android"
  assert entry["device"] == "phone-1"
  assert entry["app_version"] == "1.2.0"
  assert entry["request_id"] == "req-1"


def test_failed_login_is_logged_without_secrets(client, session, actions):
  add_user(session, username="alice")
  log_in(client, password="wrong-guess")
  assert actions[-1]["status"] == 401
  assert actions[-1]["user_id"] == session.exec(select(User)).one().id
  token = log_in(client).json()["access_token"]
  client.get(f"{API}/users/1/verify", params={"code": "12345678"})
  text = json.dumps(actions)
  for secret in ("wrong-guess", PASSWORD, token, "12345678"):
    assert secret not in text


def test_client_values_cannot_forge_or_flood_the_log(client, actions):
  client.get("/nothing", headers={"X-Device": "d" * 500, "X-Request-Id": "a b"})
  assert actions[-1]["device"] == "d" * 64
  assert re.fullmatch(r"[0-9a-f]{16}", actions[-1]["request_id"])


def test_refresh_token_reuse_is_logged(client, session, actions):
  add_user(session, username="alice")
  log_in(client)
  stolen = client.cookies.get("mr_refresh")
  client.post(f"{API}/auth/refresh")
  thief = TestClient(app, cookies={"mr_refresh": stolen})
  assert thief.post(f"{API}/auth/refresh").status_code == 401
  assert "refresh_token_reuse" in [entry["action"] for entry in actions]


def test_device_actions_are_logged(client, bearer, actions):
  url = f"{API}/logs/actions"
  pause = {"name": "playback.pause", "occurred_at": "2026-12-21T19:00:00Z"}
  body = {"actions": [{**pause, "target": "surah:18"}]}
  assert client.post(url, json=body).status_code == 401
  response = client.post(url, json=body, headers={**bearer, **PHONE})
  assert response.status_code == 204
  entry = next(e for e in actions if e["action"] == "client.playback.pause")
  assert entry["target"] == "surah:18"
  assert entry["device"] == "phone-1"
  assert entry["user_id"]

  for bad in ([], [pause] * 101, [{**pause, "name": "Bad name"}]):
    refused = client.post(url, json={"actions": bad}, headers=bearer)
    assert refused.status_code == 422


def test_socket_actions_are_logged(sockets, bearer, actions):
  phone = {"platform": "ios", "device": "phone-2", "app_version": "1.2.0"}
  with sockets.websocket_connect(f"{API}/ws/rooms") as ws:
    ws.send_json(auth_message(bearer, client=phone))
    ws.receive_json()
    ws.send_json({"type": "join", "room": "unknown:1"})
    ws.receive_json()
  logged = {e["action"]: e for e in actions if e["action"].startswith("ws.")}
  assert list(logged) == ["ws.connect", "ws.join", "ws.disconnect"]
  assert logged["ws.join"]["room"] == "unknown:1"
  assert logged["ws.join"]["allowed"] is False
  assert logged["ws.join"]["device"] == "phone-2"


def test_uvicorn_log_hides_query_strings():
  args = ("1.2.3.4:5", "GET", "/api/v1/users/1/verify?code=12345678", "1.1", 200)
  record = logging.LogRecord(
    "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d', args, None
  )
  assert HideQueryString().filter(record)
  assert record.getMessage() == (
    '1.2.3.4:5 - "GET /api/v1/users/1/verify HTTP/1.1" 200'
  )


@pytest.fixture
def fresh_action_log(monkeypatch):
  """setup_action_log() runs as if the server was just starting."""
  access = logging.getLogger("uvicorn.access")
  monkeypatch.setattr(action_logger, "handlers", [])
  monkeypatch.setattr(action_logger, "propagate", True)
  monkeypatch.setattr(access, "filters", [])
  monkeypatch.setattr(logging.getLogger("uvicorn.error"), "filters", [])
  return access


@pytest.mark.parametrize("terminal", [True, False])
def test_log_is_json_unless_in_a_terminal(fresh_action_log, monkeypatch, terminal):
  stream = StringIO()
  monkeypatch.setattr(stream, "isatty", lambda: terminal, raising=False)
  monkeypatch.setattr("sys.stderr", stream)
  setup_action_log()
  log_action("refresh_token_reuse", ip="1.2.3.4")
  line = stream.getvalue()
  assert "refresh_token_reuse" in line
  request = logging.LogRecord("uvicorn.access", logging.INFO, "", 0, "", None, None)
  assert bool(fresh_action_log.filter(request)) is not terminal
  if terminal:
    assert "\x1b[" in line
  else:
    assert json.loads(line)["ip"] == "1.2.3.4"


def terminal_line(**entry) -> str:
  message = json.dumps({"time": "2026-12-23T13:18:03+00:00", **entry})
  record = logging.LogRecord("app.actions", logging.INFO, "", 0, message, None, None)
  return TerminalFormatter().format(record)


@pytest.mark.parametrize(
  ("status", "color"), [(200, 32), (307, 36), (404, 33), (500, 31)]
)
def test_terminal_line_shows_the_request(status, color):
  line = terminal_line(
    action="my_profile",
    method="GET",
    path="/api/v1/users/me",
    status=status,
    duration_ms=8,
    user_id=1,
    request_id="8a49d15a",
    platform="android",
  )
  assert f"\x1b[{color}m{status}\x1b[0m" in line
  for text in ("GET", "/api/v1/users/me", "8 ms", "user 1", "android", "my_profile"):
    assert text in line
  assert ("8a49d15a" in line) is (status >= 400)


def test_terminal_line_removes_control_characters():
  line = terminal_line(action="ws.join", platform="a\x1b[2Jb\n", room="x\x07y")
  assert "a?[2Jb?" in line
  assert "room=x?y" in line
  assert "\n" not in line


@pytest.mark.parametrize(
  ("message", "shown"),
  [
    ('%s - "WebSocket %s" [accepted]', False),
    ("connection open", False),
    ("connection closed", False),
    ('%s - "WebSocket %s" 403', True),
    ("Exception in ASGI application\n", True),
  ],
)
def test_only_routine_socket_lines_are_hidden(message, shown):
  record = logging.LogRecord("uvicorn.error", logging.INFO, "", 0, message, None, None)
  assert HideSocketNoise().filter(record) is shown


def test_terminal_lines_are_aligned():
  request = terminal_line(
    action="a", method="GET", path="/", status=200, duration_ms=1, user_id=1
  )
  event = terminal_line(action="ws.connect", user_id=1)
  plain = [re.sub(r"\x1b\[\d+m", "", line) for line in (request, event)]
  assert plain[0].index("user 1") == plain[1].index("user 1")
