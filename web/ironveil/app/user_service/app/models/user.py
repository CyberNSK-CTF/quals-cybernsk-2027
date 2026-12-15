from uuid import UUID

from pydantic import BaseModel, ConfigDict

from auth_lib import UserRole


class User(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    password: bytes

    role: UserRole
