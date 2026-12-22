import asyncio
import time
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket
from jwt.exceptions import InvalidTokenError
from redis.exceptions import RedisError
from redis_fastapi import get_async_redis

from app.core.action_log import socket_client_info
from app.core.security import decode_access_token
from app.core.session_store import get_session
from app.modules.realtime.exceptions import (
  AuthenticationFailed,
  TooManyMessages,
  UnresponsiveConnection,
)

AUTH_TIMEOUT_SECONDS = 5
HEARTBEAT_TIMEOUT_SECONDS = 30
# After 30s of silence: probe, wait 5s, probe, wait 10s, ... then kick (75s grace).
PROBE_DELAYS_SECONDS = (5, 10, 20, 40)
# How long a revoked session can keep an open socket.
SESSION_CHECK_SECONDS = 10
MAX_MESSAGES = 60
MESSAGES_WINDOW_SECONDS = 10


@dataclass(frozen=True)
class AuthenticatedUser:
  uid: int
  username: str
  sid: str
  expires_at: int
  client: dict[str, str | None] = field(default_factory=dict)


async def get_session_redis(websocket: WebSocket) -> Any:
  """The Redis client that holds the login sessions."""
  # The library's dependency asks for a Request, but only reads its `app`.
  return await get_async_redis(websocket)


async def verify_token(token: str, redis: Any, client: Any = None) -> AuthenticatedUser:
  try:
    payload = decode_access_token(token)
  except InvalidTokenError as exc:  # bad signature, expired, malformed...
    raise AuthenticationFailed("invalid or expired token") from exc

  uid = payload.get("uid")
  username = payload.get("sub")
  if isinstance(uid, bool) or not isinstance(uid, int) or not isinstance(username, str):
    raise AuthenticationFailed("token is missing uid or sub")
  sid = payload.get("sid")
  if not isinstance(sid, str):
    raise AuthenticationFailed("token has no session")
  user = AuthenticatedUser(
    uid=uid,
    username=username,
    sid=sid,
    expires_at=payload["exp"],
    client=socket_client_info(client),
  )
  await check_session(user, redis)
  return user


async def check_session(user: AuthenticatedUser, redis: Any) -> None:
  """Raise unless the token is still valid and its session was not revoked."""
  if time.time() >= user.expires_at:
    raise AuthenticationFailed("token expired")
  try:
    active = await get_session(redis, user.sid)
  except RedisError as exc:  # cannot check: fail closed, the client reconnects
    raise AuthenticationFailed("session could not be checked") from exc
  if active is None or active[0] != user.uid:
    raise AuthenticationFailed("session ended")


async def watch_session(user: AuthenticatedUser, redis: Any) -> None:
  """Run next to an open socket; raises when its session ends."""
  while True:
    remaining = max(user.expires_at - time.time(), 0)
    await asyncio.sleep(min(SESSION_CHECK_SECONDS, remaining))
    await check_session(user, redis)


class MessageLimiter:
  """Fixed window counter for one connection."""

  def __init__(self) -> None:
    self.count = 0
    self.window_start = time.monotonic()

  def hit(self) -> None:
    now = time.monotonic()
    if now - self.window_start >= MESSAGES_WINDOW_SECONDS:
      self.count, self.window_start = 0, now
    self.count += 1
    if self.count > MAX_MESSAGES:
      raise TooManyMessages("too many messages")


async def authenticate(websocket: WebSocket, redis: Any) -> AuthenticatedUser:
  """Read the first message and turn it into a user, or raise."""
  try:
    first = await asyncio.wait_for(websocket.receive_json(), AUTH_TIMEOUT_SECONDS)
  except TimeoutError as exc:
    raise UnresponsiveConnection from exc
  except ValueError as exc:  # the client sent something that is not JSON
    raise AuthenticationFailed("first message must be JSON") from exc

  if not isinstance(first, dict) or first.get("type") != "auth":
    raise AuthenticationFailed("first message must be an auth message")
  token = first.get("token")
  if not isinstance(token, str):
    raise AuthenticationFailed("auth message needs a token")
  return await verify_token(token, redis, first.get("client"))


async def receive_alive(websocket: WebSocket) -> dict:
  """Receive the next message, probing a silent client before giving up.

  Any message counts as proof of life, not only "heartbeat".
  """
  try:
    return await asyncio.wait_for(websocket.receive_json(), HEARTBEAT_TIMEOUT_SECONDS)
  except TimeoutError:
    pass

  for attempt, delay in enumerate(PROBE_DELAYS_SECONDS, start=1):
    await websocket.send_json({"type": "ping", "attempt": attempt})
    try:
      return await asyncio.wait_for(websocket.receive_json(), delay)
    except TimeoutError:
      continue
  raise UnresponsiveConnection("heartbeat timeout")
