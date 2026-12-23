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

# Android phone over wireless debugging.
# make phone PHONE=ip:port   connect (address from the Wireless debugging screen)
# make phone-ports           forward the backend (8000) and Expo (8081) ports
# make phone-build           build and install; only needed after native changes
# make phone-start           daily development, then press "a"
ANDROID_HOME ?= $(HOME)/Android/Sdk
ADB = $(ANDROID_HOME)/platform-tools/adb

.PHONY: phone phone-ports phone-build phone-start

phone:
	@test -n "$(PHONE)" || { echo "Usage: make phone PHONE=ip:port"; exit 1; }
	@$(ADB) connect $(PHONE)
	@$(MAKE) --no-print-directory phone-ports

phone-ports:
	@$(ADB) reverse tcp:8000 tcp:8000
	@$(ADB) reverse tcp:8081 tcp:8081
	@$(ADB) reverse --list

phone-build: phone-ports
	@cd frontend/mobile && \
		ORG_GRADLE_PROJECT_reactNativeArchitectures=arm64-v8a \
		GRADLE_OPTS="-Dorg.gradle.workers.max=2 -Dorg.gradle.parallel=false" \
		bunx expo run:android

phone-start: phone-ports
	@cd frontend/mobile && bun run start
