import secrets
from hashlib import sha256
from typing import Any


class InvalidSession(Exception):
  """No active server-side session matches the supplied token."""


class SessionReuseDetected(Exception):
  """A rotated refresh token was replayed."""


def _settings():
  from app.core.config import get_settings

  return get_settings()


def digest(value: str) -> str:
  return sha256(value.encode()).hexdigest()


def _text(value: str | bytes | int | None) -> str | None:
  if value is None:
    return None
  if isinstance(value, bytes):
    return value.decode()
  return str(value)


def session_key(sid: str) -> str:
  return f"{_settings().redis_prefix}session:{sid}"


def refresh_key(token_digest: str) -> str:
  return f"{_settings().redis_prefix}refresh:{token_digest}"


def used_refresh_key(token_digest: str) -> str:
  return f"{_settings().redis_prefix}used_refresh:{token_digest}"


def user_sessions_key(user_id: int) -> str:
  return f"{_settings().redis_prefix}user_sessions:{user_id}"


def family_sessions_key(family_id: str) -> str:
  return f"{_settings().redis_prefix}family_sessions:{family_id}"


def session_refresh_key(sid: str) -> str:
  return f"{_settings().redis_prefix}session_refresh:{sid}"


def _ttl_seconds() -> int:
  return _settings().refresh_token_expire_days * 24 * 60 * 60


async def create_session(redis: Any, user_id: int) -> tuple[str, str]:
  sid = secrets.token_urlsafe(24)
  family_id = secrets.token_urlsafe(24)
  refresh_token = secrets.token_urlsafe(32)
  ttl = _ttl_seconds()
  token_digest = digest(refresh_token)

  await redis.set(session_key(sid), f"{user_id}:{family_id}", ex=ttl)
  await redis.set(refresh_key(token_digest), f"{sid}:{family_id}", ex=ttl)
  await redis.set(session_refresh_key(sid), token_digest, ex=ttl)
  await redis.sadd(user_sessions_key(user_id), sid)
  await redis.sadd(family_sessions_key(family_id), sid)
  await redis.expire(user_sessions_key(user_id), ttl)
  await redis.expire(family_sessions_key(family_id), ttl)
  return sid, refresh_token


async def get_session(redis: Any, sid: str) -> tuple[int, str] | None:
  raw = _text(await redis.get(session_key(sid)))
  if not raw or ":" not in raw:
    return None
  user_id, family_id = raw.split(":", 1)
  return int(user_id), family_id


async def rotate_refresh(redis: Any, refresh_token: str) -> tuple[str, str, int, str]:
  token_digest = digest(refresh_token)
  raw = _text(await redis.getdel(refresh_key(token_digest)))

  if raw is None:
    family_id = _text(await redis.get(used_refresh_key(token_digest)))
    if family_id is not None:
      await revoke_family(redis, family_id)
      raise SessionReuseDetected()
    raise InvalidSession()

  sid, family_id = raw.split(":", 1)
  session = await get_session(redis, sid)
  if session is None or session[1] != family_id:
    raise InvalidSession()

  ttl = _ttl_seconds()
  await redis.set(used_refresh_key(token_digest), family_id, ex=ttl)

  new_refresh = secrets.token_urlsafe(32)
  new_digest = digest(new_refresh)
  await redis.set(refresh_key(new_digest), f"{sid}:{family_id}", ex=ttl)
  await redis.set(session_refresh_key(sid), new_digest, ex=ttl)
  await redis.expire(session_key(sid), ttl)
  return sid, new_refresh, session[0], family_id


async def revoke_session(redis: Any, sid: str) -> None:
  raw = _text(await redis.get(session_key(sid)))
  if not raw or ":" not in raw:
    return
  user_id, family_id = raw.split(":", 1)

  token_digest = _text(await redis.get(session_refresh_key(sid)))
  if token_digest is not None:
    await redis.delete(refresh_key(token_digest))
  await redis.delete(session_key(sid))
  await redis.delete(session_refresh_key(sid))
  await redis.srem(user_sessions_key(user_id), sid)
  await redis.srem(family_sessions_key(family_id), sid)


async def revoke_user_sessions(redis: Any, user_id: int) -> None:
  members = await redis.smembers(user_sessions_key(user_id)) or ()
  for raw in list(members):
    sid = _text(raw)
    if sid:
      await revoke_session(redis, sid)
  await redis.delete(user_sessions_key(user_id))


async def revoke_family(redis: Any, family_id: str) -> None:
  members = await redis.smembers(family_sessions_key(family_id)) or ()
  for raw in list(members):
    sid = _text(raw)
    if sid:
      await revoke_session(redis, sid)
  await redis.delete(family_sessions_key(family_id))
