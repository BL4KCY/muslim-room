import asyncio
from contextlib import asynccontextmanager, suppress

import resend
from fastapi import FastAPI
from redis_fastapi import FastAPIRedis, get_settings
from starlette.middleware.sessions import SessionMiddleware

from app.api.router import router as api_router
from app.core.config import get_settings as get_app_settings
from app.modules.realtime.publisher import create_publisher
from app.modules.realtime.subscriber import start_subscriber

app_settings = get_app_settings()

redis_setting = get_settings()
redis_setting.prefix = app_settings.redis_prefix
redis_setting.url = app_settings.redis_url
redis_setting.default_ttl = app_settings.redis_default_ttl
redis_setting.max_connections = app_settings.redis_max_connections


@asynccontextmanager
async def lifespan(app: FastAPI):
  # Startup
  ## resend
  resend.api_key = app_settings.smtp_resend_apikey
  ## Redis publisher: one client shared by all connections
  app.state.publisher = create_publisher()
  ## Redis subscriber: runs in the background while the app serves requests
  subscriber_task = asyncio.create_task(start_subscriber())
  yield
  # Shutdown
  subscriber_task.cancel()
  with suppress(asyncio.CancelledError):
    await subscriber_task
  await app.state.publisher.aclose()


def create_app():

  app = FastAPI(
    title=app_settings.app_name,
    version=app_settings.app_version,
    docs_url="/docs" if app_settings.debug else None,
    redoc_url="/redoc" if app_settings.debug else None,
    lifespan=lifespan,
  )

  FastAPIRedis(app).lifespan().caching()

  app.add_middleware(
    SessionMiddleware,
    secret_key=app_settings.session_secret,
    same_site="lax",
    https_only=False,  # False for local develepment
  )

  app.include_router(api_router)

  return app


app = create_app()
