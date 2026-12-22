from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import HTTPException, Request, status
from redis_fastapi import AsyncRedisDep

USER_REQUESTS_PER_MINUTE = 300
# Counted per account, so changing IP address does not give more guesses.
PASSWORD_ATTEMPTS = 10
PASSWORD_WINDOW_SECONDS = 15 * 60


async def enforce_limit(redis: Any, key: str, limit: int, window_seconds: int) -> None:
  count = await redis.incr(key)
  # nx: only when there is no expiry yet, so a lost call cannot block a key forever.
  await redis.expire(key, window_seconds, nx=True)
  if count > limit:
    raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="too many requests")


def make_rate_limit(limit: int, window_seconds: int) -> Callable[..., Awaitable[None]]:
  async def dependency(request: Request, redis: AsyncRedisDep) -> None:
    host = request.client.host if request.client else "unknown"
    key = f"ratelimit:{request.url.path}:{host}"
    await enforce_limit(redis, key, limit, window_seconds)

  return dependency


async def limit_user(redis: Any, user_id: int) -> None:
  await enforce_limit(redis, f"ratelimit:user:{user_id}", USER_REQUESTS_PER_MINUTE, 60)


async def limit_password_attempts(redis: Any, key: str) -> None:
  """Call before checking a password; delete the key when the password is right."""
  await enforce_limit(redis, key, PASSWORD_ATTEMPTS, PASSWORD_WINDOW_SECONDS)
