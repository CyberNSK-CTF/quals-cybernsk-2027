from fastapi import FastAPI

from app import api, lifecycle

app = FastAPI(
    lifespan=lifecycle.lifespan,
    title="FlagService API",
    description="CTF2026 FlagService",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.include_router(api.router)
