#!/usr/bin/env python3
"""Pretend the playlist service removed a user's access to a room.

Run from the project root:
  uv run python -m scripts.fake_revoke USER_ID ROOM
"""

import argparse
import asyncio

from app.modules.realtime.publisher import create_publisher, publish_access_revoked


async def main() -> None:
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument("user_id", type=int)
  parser.add_argument("room")
  args = parser.parse_args()
  client = create_publisher()
  try:
    await publish_access_revoked(client, args.room, args.user_id)
    print(f"revoked user {args.user_id} from {args.room}")
  finally:
    await client.aclose()


if __name__ == "__main__":
  asyncio.run(main())
