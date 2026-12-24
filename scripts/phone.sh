#!/usr/bin/env bash
# Run everything on one Tailscale address: the website, the API and Expo.
#   make phone   only your Tailscale devices, live reload
#   make public  anyone with the link (Tailscale Funnel), built website
# Each service has its own tmux window. Stop everything with `make stop`.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$(id -u)" = 0 ]; then
  echo "Run this without sudo: root-owned files break the next build."
  exit 1
fi
SESSION=muslim
MODE="${1:-private}"

tailscale status >/dev/null || { echo "Run first: sudo tailscale up"; exit 1; }
HOST="$(tailscale status --json | jq -r '.Self.DNSName | rtrimstr(".")')"
IP="$(tailscale ip -4)"

# The website's server calls the API here too: the backend only trusts this origin.
WEB_ENV="BACKEND_URL=https://$HOST"
if [ "$MODE" = public ]; then
  SHARE=funnel
  BACKEND="DEBUG=false uv run fastapi run app/app.py --host 127.0.0.1 --port 8000"
  WEB="$WEB_ENV bun run start"
else
  SHARE=serve
  BACKEND="uv run fastapi dev app/app.py --port 8000"
  WEB="$WEB_ENV DEV_HOST=$HOST bun run dev"
fi

# Restart if already running (`make all` uses the same session and ports).
if tmux kill-session -t "=$SESSION" 2>/dev/null; then sleep 3; fi
if ss -ltnH 'sport = :8000 or sport = :8081 or sport = :5173' | grep . >/dev/null; then
  echo "Port 8000, 8081 or 5173 is in use. Stop the other backend, Expo or website first."
  exit 1
fi

# Setup runs here, so any error shows before the windows open.
docker compose up -d db redis
until docker exec postgres pg_isready -q; do sleep 1; done
uv run alembic upgrade head
(cd frontend/mobile && bun install)
(cd frontend/web && bun install)
if [ "$MODE" = public ]; then
  (cd frontend/web && env "$WEB_ENV" bun run build)
fi

# Each window runs a shell, so it stays open (with the error) if a command fails.
window() {
  tmux new-window -t "$SESSION" -n "$1" -c "$PWD"
  tmux send-keys -t "$SESSION:$1" "$2" Enter
}

tmux new-session -d -s "$SESSION" -n backend -c "$PWD"
tmux set-option -t "$SESSION" mouse on
tmux send-keys -t "$SESSION:backend" "$BACKEND" Enter
window db "docker compose logs -f --tail 50 db"
window redis "docker compose logs -f --tail 50 redis"

echo "Waiting for the backend..."
if curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null \
  http://localhost:8000/openapi.json; then
  # Only the API is shared: /docs stays on http://localhost:8000/docs.
  tailscale "$SHARE" --bg --set-path /api/v1 http://127.0.0.1:8000/api/v1 >/dev/null
  tailscale "$SHARE" --bg 5173 >/dev/null
  window web "cd frontend/web && $WEB"
  window mobile "cd frontend/mobile && EXPO_PUBLIC_API_URL=https://$HOST REACT_NATIVE_PACKAGER_HOSTNAME=$IP bunx expo start --dev-client -c"
  echo "Open: https://$HOST"
  if [ "$MODE" = public ]; then
    echo "ANYONE can open this address until you run: make stop"
  fi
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
