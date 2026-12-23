import asyncio
import json
from contextlib import suppress

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.action_log import log_action
from app.core.config import get_settings
from app.modules.realtime.access import get_access_checker
from app.modules.realtime.manager import manager
from app.modules.realtime.publisher import (
  ACCESS_CHANGED,
  ACCESS_REVOKED,
  CHANNEL_PREFIX,
)

ROOM_PATTERN = f"{CHANNEL_PREFIX}*"
RETRY_DELAY_SECONDS = 5


async def deliver(raw: str) -> None:
  """Hand one event to the local sockets that joined its room."""
  try:
    envelope = json.loads(raw)
    room = envelope["room"]
    if not isinstance(room, str):
      raise TypeError("room must be a string")
    revoked_user = None
    if envelope.get("type") == ACCESS_REVOKED:
      revoked_user = envelope["data"]["user_id"]
      if not isinstance(revoked_user, int):
        raise TypeError("user_id must be an integer")
  except (ValueError, KeyError, TypeError):
    # One bad event must not kill the subscriber.
    print(f"Ignoring bad event: {raw!r}")
    return
  # The access events are instructions for the server: they are not forwarded.
  if revoked_user is not None:
    await manager.revoke(room, revoked_user)
  elif envelope.get("type") == ACCESS_CHANGED:
    await manager.recheck(room, get_access_checker())
  else:
    await manager.broadcast(room, envelope)


async def start_subscriber() -> None:
  """Listen for room events until cancelled, reconnecting if Redis fails."""
  while True:
    # decode_responses=True converts byte payloads to Python strings automatically
    client = Redis.from_url(get_settings().redis_url, decode_responses=True)
    pubsub = client.pubsub()

    try:
      await pubsub.psubscribe(ROOM_PATTERN)
      log_action("ws.subscribed", rooms=ROOM_PATTERN)
      # A revocation may have been published while we were not listening.
      await manager.recheck_all(get_access_checker())

      # Waits without blocking the rest of the app
      async for message in pubsub.listen():
        # Skip the subscribe confirmation
        if message["type"] == "pmessage":
          await deliver(message["data"])

    except RedisError as e:
      print(f"Redis error: {e}. Retrying in {RETRY_DELAY_SECONDS}s")

    finally:
      # Closing the connection also ends the subscription
      with suppress(RedisError):
        await pubsub.aclose()
        await client.aclose()

    await asyncio.sleep(RETRY_DELAY_SECONDS)
