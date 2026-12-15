from contextlib import asynccontextmanager
from datetime import datetime, UTC

from fastapi import FastAPI

from app.database.seed import seed_admin_totp
from app.database.sql import engine, init_models
from app.service.watchdog import start_watchdog


async def on_startup(app: FastAPI):
    await init_models()
    await seed_admin_totp()
    app.state.started_at = datetime.now(UTC)
    app.state.watchdog = await start_watchdog()


async def on_shutdown(app: FastAPI):
    watchdog = getattr(app.state, "watchdog", None)
    if watchdog:
        watchdog.cancel()
    await engine.dispose()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await on_startup(app)

    yield

    await on_shutdown(app)
