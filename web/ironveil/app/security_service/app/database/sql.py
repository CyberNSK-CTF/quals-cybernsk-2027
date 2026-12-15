import os

from sqlalchemy.ext.asyncio import create_async_engine

from app.entity.base import BaseEntity

DATABASE_URL = os.getenv("DATABASE_URL")

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    pool_size=20,
    max_overflow=20,
    pool_timeout=30,
    pool_pre_ping=True,
)


async def init_models():
    from app.entity import totp

    async with engine.begin() as conn:
        await conn.run_sync(BaseEntity.metadata.create_all)
