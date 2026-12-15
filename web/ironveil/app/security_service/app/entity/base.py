from typing import Any

from sqlalchemy.orm import DeclarativeBase


class BaseEntity(DeclarativeBase):
    id: Any
