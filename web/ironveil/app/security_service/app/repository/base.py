from typing import Any, Generic, Optional, Type, TypeVar

from sqlalchemy import delete, exists, select
from sqlalchemy.ext.asyncio import AsyncSession

T = TypeVar("T")


class BaseRepository(Generic[T]):
    def __init__(self, model: Type[T], session: AsyncSession):
        self._model = model
        self._session = session

    async def create(self, obj: T) -> T:
        self._session.add(obj)
        await self._session.flush()
        return obj

    async def get_by_id(self, obj_id: Any) -> Optional[T]:
        stmt = select(self._model).where(self._model.id == obj_id)
        return await self._session.scalar(stmt)

    async def get_one(self, **filters) -> Optional[T]:
        stmt = select(self._model).filter_by(**filters)
        return await self._session.scalar(stmt)

    async def get_many(self, **filters) -> list[T]:
        stmt = select(self._model).filter_by(**filters)
        rows = await self._session.scalars(stmt)
        return list(rows)

    async def update(self, obj: T) -> T:
        await self._session.merge(obj)
        await self._session.flush()
        return obj

    async def delete_by_id(self, obj_id: Any) -> bool:
        stmt = delete(self._model).where(self._model.id == obj_id)
        result = await self._session.execute(stmt)
        return bool(getattr(result, "rowcount", 1))

    async def exists(self, **filters) -> bool:
        stmt = select(exists(select(self._model).filter_by(**filters)))
        return bool(await self._session.scalar(stmt))

    async def commit(self) -> None:
        await self._session.commit()

    async def rollback(self) -> None:
        await self._session.rollback()

    @property
    def session(self) -> AsyncSession:
        return self._session
