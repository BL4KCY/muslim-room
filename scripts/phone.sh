#!/usr/bin/env bash
# Test the mobile app on a real phone over Tailscale. Ctrl+C stops everything.
set -euo pipefail
cd "$(dirname "$0")/.."

tailscale status >/dev/null || { echo "Run first: sudo tailscale up"; exit 1; }
HOST="$(tailscale status --json | jq -r '.Self.DNSName | rtrimstr(".")')"
IP="$(tailscale ip -4)"
LOG=/tmp/muslim-backend.log

# `make all` uses the same ports, so stop it first.
if tmux kill-session -t =muslim 2>/dev/null; then sleep 3; fi

docker compose up -d db redis
tailscale serve --bg 8000 >/dev/null
until docker exec postgres pg_isready -q; do sleep 1; done
uv run alembic upgrade head

uv run fastapi dev app/app.py --port 8000 >"$LOG" 2>&1 &
trap 'kill %1 2>/dev/null || true' EXIT

echo "Waiting for the backend..."
curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null \
  "https://$HOST/openapi.json" || { tail -30 "$LOG"; exit 1; }

echo "Backend: https://$HOST   Logs: tail -f $LOG"
cd frontend/mobile
bun install
EXPO_PUBLIC_API_URL="https://$HOST" REACT_NATIVE_PACKAGER_HOSTNAME="$IP" \
  bunx expo start --dev-client -c