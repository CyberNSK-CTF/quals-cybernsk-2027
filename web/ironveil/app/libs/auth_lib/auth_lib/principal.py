from abc import ABC, abstractmethod
from typing import Any
from uuid import UUID

from auth_lib.role import UserRole


class Principal(ABC):
    @property
    @abstractmethod
    def principal_id(self) -> Any: ...

    @property
    @abstractmethod
    def capabilities(self) -> set[str]: ...

    def can(self, capability: str) -> bool:
        return capability in self.capabilities


class UserPrincipal(Principal):
    def __init__(self, user_id: UUID, role: UserRole):
        self.__user_id = user_id
        self.__role = role

        self.__capabilities = {"kind:user"}
        if role == UserRole.ADMIN:
            self.__capabilities.add("kind:admin")

    @property
    def principal_id(self) -> UUID:
        return self.__user_id

    @property
    def role(self) -> UserRole:
        return self.__role

    @property
    def capabilities(self) -> set[str]:
        return set(self.__capabilities)


class ServicePrincipal(Principal):
    def __init__(self, service_name: str, scope: str):
        self.__service_name = service_name

        self.__capabilities = set(scope.split())

    @property
    def principal_id(self) -> str:
        return self.__service_name

    @property
    def capabilities(self) -> set[str]:
        return set(self.__capabilities)
