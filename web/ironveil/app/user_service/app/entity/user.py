import uuid

from auth_lib import UserRole
from sqlalchemy import Enum as SqlEnum
from sqlalchemy import LargeBinary
from sqlalchemy.orm import Mapped, mapped_column

from app.entity.base import BaseEntity


class UserEntity(BaseEntity):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)

    username: Mapped[str] = mapped_column(unique=True, index=True)
    password: Mapped[bytes] = mapped_column(LargeBinary)

    role: Mapped[UserRole] = mapped_column(
        SqlEnum(UserRole, name="user_role_enum"), default=UserRole.USER, nullable=False
    )
