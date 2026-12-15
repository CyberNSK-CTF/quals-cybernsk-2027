from uuid import UUID

from pydantic import BaseModel, ConfigDict

from auth_lib import UserRole


class UserDTO(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    role: UserRole


class UserListDTO(BaseModel):
    items: list[UserDTO]
    total: int
