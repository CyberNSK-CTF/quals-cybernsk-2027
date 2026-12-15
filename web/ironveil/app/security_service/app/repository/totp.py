from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependency.session import get_session
from app.entity.totp import TOTPSecretEntity
from app.repository.base import BaseRepository


class TOTPSecretRepository(BaseRepository[TOTPSecretEntity]):
    def __init__(self, session: AsyncSession):
        super().__init__(TOTPSecretEntity, session)

    async def get_by_username(self, username: str) -> TOTPSecretEntity | None:
        return await self.get_one(username=username)

    async def get_by_username_for_update(
        self, username: str
    ) -> TOTPSecretEntity | None:
        stmt = select(self._model).filter_by(username=username).with_for_update()
        return await self._session.scalar(stmt)

    async def create_secret(self, username: str, secret: str) -> TOTPSecretEntity:
        entity = TOTPSecretEntity(username=username, secret=secret)
        return await self.create(entity)


def get_totp_repository(
    session: AsyncSession = Depends(get_session),
) -> TOTPSecretRepository:
    return TOTPSecretRepository(session)
