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
	@-tmux kill-session -t =muslim
	@-tailscale serve --https=443 off

start_fresh:
	@docker exec -it postgres psql -U postgres -d postgres -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO postgres; GRANT ALL ON SCHEMA public TO public;"
	@rm -f migrations/versions/*.py
	@uv run alembic revision --autogenerate -m "initial schema"
	@uv run alembic upgrade head

.PHONY: phone public apk apk-public
# Everything on your Tailscale address, for your own devices
phone:
	@bash scripts/phone.sh

# The same, open to the internet until `make stop`
public:
	@bash scripts/phone.sh public

apk:
	@bash scripts/apk.sh

# Standalone app that works without Tailscale
apk-public:
	@bash scripts/apk.sh public

.PHONY: release
# Publish the built app on GitHub: make release VERSION=v1.0.0
release:
	@bash scripts/release.sh "$(VERSION)"
