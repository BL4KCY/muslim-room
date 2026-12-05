from collections.abc import Awaitable, Callable

from fastapi import HTTPException, Request, status
from redis_fastapi import AsyncRedisDep


def make_rate_limit(limit: int, window_seconds: int) -> Callable[..., Awaitable[None]]:
  async def dependency(request: Request, redis: AsyncRedisDep) -> None:
    host = request.client.host if request.client else "unknown"
    key = f"ratelimit:{request.url.path}:{host}"
    count = await redis.incr(key)
    if count == 1:
      await redis.expire(key, window_seconds)
    if count > limit:
      raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="too many requests")

  return dependency
