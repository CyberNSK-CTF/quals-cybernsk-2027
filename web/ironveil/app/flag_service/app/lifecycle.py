from contextlib import asynccontextmanager

from fastapi import FastAPI


async def on_startup(_: FastAPI):
    pass


async def on_shutdown(_: FastAPI):
    pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    await on_startup(app)

    yield

    await on_shutdown(app)
