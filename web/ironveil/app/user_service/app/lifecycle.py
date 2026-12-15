from contextlib import asynccontextmanager
from datetime import datetime, UTC

from fastapi import FastAPI

from app.client.security import security_client
from app.database.seed import seed_admin
from app.database.sql import engine, init_models


async def on_startup(app: FastAPI):
    await init_models()
    await seed_admin()
    app.state.started_at = datetime.now(UTC)


async def on_shutdown(_: FastAPI):
    await security_client.close()
    await engine.dispose()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await on_startup(app)

    yield

    await on_shutdown(app)
