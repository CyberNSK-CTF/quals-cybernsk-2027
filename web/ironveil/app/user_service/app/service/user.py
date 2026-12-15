from typing import Optional
from uuid import UUID

from fastapi import Depends

from app.models.user import User
from app.repository.user import UserRepository, get_user_repository
from app.v1.dto.user import UserDTO, UserListDTO


class UserService:
    def __init__(self, user_repository: UserRepository):
        self.__user_repository = user_repository

    async def get_by_username(self, username: str) -> Optional[User]:
        return await self.__user_repository.get_by_username(username)

    async def get_by_id(self, user_id: UUID) -> Optional[User]:
        return await self.__user_repository.get_by_id(user_id)

    async def create_user(self, username: str, password: bytes):
        user = await self.__user_repository.create_user(
            username=username, password=password
        )
        return user

    async def commit(self) -> None:
        await self.__user_repository.commit()

    async def rollback(self) -> None:
        await self.__user_repository.rollback()

    async def get_users(self, page: int = 1, page_size: int = 10) -> UserListDTO:
        offset = (page - 1) * page_size

        items, total = await self.__user_repository.get_page(
            limit=page_size, offset=offset
        )

        return UserListDTO(
            items=[UserDTO.model_validate(user) for user in items],
            total=total,
        )


async def get_user_service(
    repository: UserRepository = Depends(get_user_repository),
) -> UserService:
    return UserService(repository)
