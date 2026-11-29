CERT="app/certs/cert.pem"
KEY="app/certs/key.pem"

dev:
	@uv run fastapi dev

devs:
	@FASTAPI_ENV=development uv run uvicorn main:app --reload --ssl-keyfile=${KEY} --ssl-certfile=${CERT}

up:
	@docker compose up -d

down:
	@docker compose down