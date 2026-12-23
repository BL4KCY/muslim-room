import asyncio
from contextlib import asynccontextmanager, suppress
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import SecretStr
from redis_fastapi import FastAPIRedis, get_settings
from starlette.middleware.sessions import SessionMiddleware

from app.api.router import router as api_router
from app.core.action_log import log_requests, setup_action_log
from app.core.config import get_settings as get_app_settings
from app.modules.realtime.publisher import create_publisher
from app.modules.realtime.subscriber import start_subscriber

app_settings = get_app_settings()

redis_setting = get_settings()
redis_setting.prefix = app_settings.redis_prefix
# Set individual fields: RedisSettings ignores `password` when `url` is set.
redis_url = urlparse(app_settings.redis_url)
redis_setting.host = redis_url.hostname or redis_setting.host
redis_setting.port = redis_url.port or redis_setting.port
if redis_url.username:
  redis_setting.username = redis_url.username
if redis_url.password:
  redis_setting.password = SecretStr(redis_url.password)
# Clear url so the KV fields above (including REDIS_PASSWORD) are actually used.
redis_setting.url = None
redis_setting.default_ttl = app_settings.redis_default_ttl
redis_setting.max_connections = app_settings.redis_max_connections


@asynccontextmanager
async def lifespan(app: FastAPI):
  # Startup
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
  setup_action_log()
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
    https_only=not app_settings.debug,
  )
  app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
  )

  app.include_router(api_router)

  @app.middleware("http")
  async def cookie_csrf_guard(request, call_next):
    if request.method in {"GET", "HEAD", "OPTIONS"}:
      return await call_next(request)
    if request.headers.get("authorization"):
      return await call_next(request)
    if app_settings.auth_cookie_name not in request.cookies:
      return await call_next(request)
    origin = request.headers.get("origin")
    # Our own address, and the website when it runs on another one.
    trusted_hosts = {
      urlparse(app_settings.app_public_url).netloc,
      urlparse(app_settings.google_post_login_redirect).netloc,
    }
    if origin and urlparse(origin).netloc not in trusted_hosts:
      return JSONResponse(
        status_code=403, content={"detail": "cross-origin request rejected"}
      )
    return await call_next(request)

  # Added last, so it also sees the requests refused by the other middlewares.
  app.middleware("http")(log_requests)

  return app


app = create_app()
