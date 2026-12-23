#!/usr/bin/env bash
# Test the mobile app on a real phone over Tailscale.
# Each service has its own tmux window. Stop everything with `make stop`.
set -euo pipefail
cd "$(dirname "$0")/.."
SESSION=muslim

tailscale status >/dev/null || { echo "Run first: sudo tailscale up"; exit 1; }
HOST="$(tailscale status --json | jq -r '.Self.DNSName | rtrimstr(".")')"
IP="$(tailscale ip -4)"

# Restart if already running (`make all` uses the same session and ports).
if tmux kill-session -t "=$SESSION" 2>/dev/null; then sleep 3; fi
if ss -ltnH 'sport = :8000 or sport = :8081' | grep -q .; then
  echo "Port 8000 or 8081 is in use. Stop the other backend or Expo first."
  exit 1
fi

# Setup runs here, so any error shows before the windows open.
docker compose up -d db redis
tailscale serve --bg 8000 >/dev/null
until docker exec postgres pg_isready -q; do sleep 1; done
uv run alembic upgrade head
(cd frontend/mobile && bun install)

# Each window runs a shell, so it stays open (with the error) if a command fails.
window() {
  tmux new-window -t "$SESSION" -n "$1" -c "$PWD"
  tmux send-keys -t "$SESSION:$1" "$2" Enter
}

tmux new-session -d -s "$SESSION" -n backend -c "$PWD"
tmux set-option -t "$SESSION" mouse on
tmux send-keys -t "$SESSION:backend" \
  "uv run fastapi dev app/app.py --port 8000" Enter
window db "docker compose logs -f --tail 50 db"
window redis "docker compose logs -f --tail 50 redis"

echo "Waiting for the backend..."
if curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null \
  "https://$HOST/openapi.json"; then
  window mobile "cd frontend/mobile && EXPO_PUBLIC_API_URL=https://$HOST REACT_NATIVE_PACKAGER_HOSTNAME=$IP bunx expo start --dev-client -c"
else
  echo "The backend did not start. Check its window."
  tmux select-window -t "$SESSION:backend"
fi

if [ ! -t 1 ]; then
  echo "Running. Attach with: tmux attach -t $SESSION"
elif [ -n "${TMUX:-}" ]; then
  tmux switch-client -t "$SESSION"
else
  tmux attach -t "$SESSION"
fi
