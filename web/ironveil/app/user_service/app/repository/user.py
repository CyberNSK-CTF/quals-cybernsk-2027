from auth_lib import UserRole
from fastapi import Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependency.session import get_session
from app.entity.user import UserEntity
from app.repository.base import BaseRepository


class UserRepository(BaseRepository[UserEntity]):
    def __init__(self, session: AsyncSession):
        super().__init__(UserEntity, session)

    async def get_by_username(self, username: str) -> UserEntity | None:
        return await self.get_one(username=username)

    async def create_user(
        self, username: str, password: bytes, role: UserRole = UserRole.USER
    ) -> UserEntity:
        user = UserEntity(username=username, password=password, role=role)
        return await self.create(user)

    async def get_page(
        self, limit: int = 10, offset: int = 0
    ) -> tuple[list[UserEntity], int]:
        stmt = select(self._model).order_by(self._model.id).limit(limit).offset(offset)
        items = list(await self._session.scalars(stmt))

        count_stmt = select(func.count()).select_from(self._model)
        total = await self._session.scalar(count_stmt)

        return items, total


def get_user_repository(
    session: AsyncSession = Depends(get_session),
) -> UserRepository:
    return UserRepository(session)
