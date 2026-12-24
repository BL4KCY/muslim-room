"""Action logs: one JSON object per line, for every request and client action.

In a terminal the same entries are shown as short coloured lines instead.

Never pass passwords, tokens or verification codes to `log_action`. Values sent by
the client (platform, device...) are untrusted: useful for support, never as proof.
"""

import json
import logging
import re
import secrets
import sys
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from fastapi import Request

logger = logging.getLogger("app.actions")
MAX_CLIENT_VALUE = 64
REQUEST_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")


class HideQueryString(logging.Filter):
  """Uvicorn logs full URLs, and ours can carry verification and OAuth codes."""

  def filter(self, record: logging.LogRecord) -> bool:
    # uvicorn.access arguments: client, method, path, HTTP version, status
    if isinstance(record.args, tuple) and len(record.args) == 5:
      client, method, path, version, status = record.args
      record.args = (client, method, str(path).partition("?")[0], version, status)
    return True


RED, GREEN, YELLOW, CYAN = 31, 32, 33, 36
BOLD, DIM = 1, 2


def _paint(value: Any, style: int, width: int = 0) -> str:
  # Client values may hold control characters, which could change the terminal.
  text = "".join(c if c.isprintable() else "?" for c in str(value))
  return f"\x1b[{style}m{text:<{width}}\x1b[0m"


def _status_color(status: int) -> int:
  if status >= 500:
    return RED
  if status >= 400:
    return YELLOW
  return CYAN if status >= 300 else GREEN


class TerminalFormatter(logging.Formatter):
  """One aligned, coloured line per entry, for reading while developing."""

  def format(self, record: logging.LogRecord) -> str:
    entry = json.loads(record.getMessage())
    local_time = datetime.fromisoformat(entry.pop("time")).astimezone()
    action = entry.pop("action")
    user_id = entry.pop("user_id", None)
    user = "-" if user_id is None else f"user {user_id}"
    platform = entry.pop("platform", None) or "-"
    # Kept in the JSON logs, too long for a terminal line.
    for key in ("device", "app_version", "ip", "occurred_at"):
      entry.pop(key, None)

    parts = [_paint(f"{local_time:%H:%M:%S}", DIM)]
    if "status" in entry:
      status = entry["status"]
      parts += [
        _paint(entry["method"], CYAN, 7),
        _paint(status, _status_color(status)),
        _paint(entry["path"], BOLD, 34),
        _paint(f"{entry['duration_ms']} ms", DIM, 8),
        _paint(user, CYAN, 8),
        _paint(platform, DIM, 8),
        _paint(action, DIM),
      ]
      if status >= 400:
        parts.append(_paint(f"req {entry['request_id']}", DIM))
    else:
      # These widths line the user up with the request lines.
      parts += [_paint("EVENT", CYAN, 12), _paint(action, BOLD, 44)]
      parts += [_paint(user, CYAN, 8), _paint(platform, DIM, 8)]
      parts += [_paint(f"{k}={v}", DIM) for k, v in entry.items() if v is not None]
    return "  ".join(parts)


class HideSocketNoise(logging.Filter):
  """Hides what our ws.connect and ws.disconnect lines already say.

  Refused connections and errors stay visible.
  """

  NOISE = frozenset(
    {'%s - "WebSocket %s" [accepted]', "connection open", "connection closed"}
  )

  def filter(self, record: logging.LogRecord) -> bool:
    return record.msg not in self.NOISE


def setup_action_log() -> None:
  if logger.handlers:
    return
  handler = logging.StreamHandler()
  if sys.stderr.isatty():
    handler.setFormatter(TerminalFormatter())
    # It would repeat every request.
    # A filter, because uvicorn can enable its logger again after this.
    logging.getLogger("uvicorn.access").addFilter(lambda record: False)
    logging.getLogger("uvicorn.error").addFilter(HideSocketNoise())
  else:
    handler.setFormatter(logging.Formatter("%(message)s"))
  logger.addHandler(handler)
  logger.setLevel(logging.INFO)
  logger.propagate = False
  logging.getLogger("uvicorn.access").addFilter(HideQueryString())


def log_action(action: str, **fields: Any) -> None:
  entry = {"time": datetime.now(UTC).isoformat(), "action": action, **fields}
  # json.dumps escapes line breaks, so a client cannot forge extra log lines.
  logger.info(json.dumps(entry, default=str))


def _clean(value: Any) -> str | None:
  return value[:MAX_CLIENT_VALUE] if isinstance(value, str) and value else None


def client_info(source: Mapping[str, Any]) -> dict[str, str | None]:
  """Client metadata from HTTP headers."""
  return {
    "platform": _clean(source.get("x-platform")),
    "device": _clean(source.get("x-device")),
    "app_version": _clean(source.get("x-app-version")),
  }


def socket_client_info(source: Any) -> dict[str, str | None]:
  """The same metadata from a WebSocket auth message (browsers can't set headers)."""
  data = source if isinstance(source, dict) else {}
  return {key: _clean(data.get(key)) for key in ("platform", "device", "app_version")}


async def log_requests(request: Request, call_next):
  started = time.perf_counter()
  sent_id = request.headers.get("x-request-id", "")
  request_id = sent_id if REQUEST_ID.fullmatch(sent_id) else secrets.token_hex(8)
  status = 500  # what the client gets if the handler raises
  try:
    response = await call_next(request)
    status = response.status_code
    response.headers["X-Request-Id"] = request_id
    return response
  finally:
    endpoint = request.scope.get("endpoint")
    log_action(
      getattr(endpoint, "__name__", "unknown"),
      method=request.method,
      # The path only: query strings can carry codes.
      path=request.url.path,
      status=status,
      duration_ms=round((time.perf_counter() - started) * 1000),
      # Set by get_current_user and by login.
      user_id=getattr(request.state, "user_id", None),
      ip=request.client.host if request.client else None,
      request_id=request_id,
      **client_info(request.headers),
    )
