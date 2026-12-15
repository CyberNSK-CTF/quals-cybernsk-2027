from fastapi import FastAPI

from app import api, lifecycle

app = FastAPI(
    lifespan=lifecycle.lifespan,
    title="SecurityService API",
    description="CTF2026 SecurityService",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.include_router(api.router)
