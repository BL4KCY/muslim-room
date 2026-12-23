CERT="app/certs/cert.pem"
KEY="app/certs/key.pem"

migrate:
	@uv run alembic upgrade head

dev: migrate
	@uv run fastapi dev app/app.py --host 0.0.0.0 --port 8000

devs:
	@FASTAPI_ENV=development uv run uvicorn main:app --reload --ssl-keyfile=${KEY} --ssl-certfile=${CERT}

up:
	@docker compose up -d

down:
	@docker compose down

reset-db:
	@rm -f dev.db && uv run alembic upgrade head && touch app/db/database.py
	@echo "✅ dev.db recreated and server reloaded"

.PHONY: web mobile

web:
	@cd frontend/web && bun run dev

mobile:
	@cd frontend/mobile && bun run tunnel

.PHONY: all stop

# Everything at once, in one tmux session
all:
	@./frontend/run-all.sh

stop:
	@tmux kill-session -t =muslim

