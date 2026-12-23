#!/usr/bin/env bash
# Starts Redis, the backend, a Cloudflare tunnel, the web app and Expo,
# each in its own tmux window. Use `make all` and `make stop` from the repo root.
# TUNNEL=0 skips the public tunnel (emulator only).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SESSION=muslim

attach() {
  [ -t 1 ] || { echo "Running. Attach with: tmux attach -t $SESSION"; return; }
  if [ -n "${TMUX:-}" ]; then tmux switch-client -t "$SESSION"; else tmux attach -t "$SESSION"; fi
}

if tmux has-session -t "=$SESSION" 2>/dev/null; then
  attach
  exit 0
fi

# Install dependencies first, so a fresh clone works and a failure shows up here.
for app in web mobile; do
  (cd "$ROOT/frontend/$app" && bun install)
done

docker compose -f "$ROOT/docker-compose.yaml" up -d redis

# Each window runs a shell, so it stays open (with the error) if a command fails.
window() {
  tmux new-window -t "$SESSION" -n "$1" -c "$ROOT"
  tmux send-keys -t "$SESSION:$1" "$2" Enter
}

tmux new-session -d -s "$SESSION" -n backend -c "$ROOT"
tmux send-keys -t "$SESSION:backend" "make dev" Enter

mobile_cmd="make mobile"
if [ "${TUNNEL:-1}" = 1 ]; then
  log="$(mktemp)"
  window tunnel "cloudflared tunnel --url http://localhost:8000 2>&1 | tee $log"
  echo "Waiting for the Cloudflare link..."
  url=""
  for _ in $(seq 30); do
    url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$log" | grep -v '//api\.' | head -1 || true)"
    [ -n "$url" ] && break
    sleep 1
  done
  if [ -n "$url" ]; then
    echo "Backend public link: $url"
    mobile_cmd="EXPO_PUBLIC_API_URL=$url make mobile"
  else
    echo "No Cloudflare link yet: check the 'tunnel' window. Mobile starts without it."
  fi
fi

window web "make web"
window mobile "$mobile_cmd"
tmux select-window -t "$SESSION:mobile"
attach
