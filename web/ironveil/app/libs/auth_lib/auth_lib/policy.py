from abc import ABC, abstractmethod

from fastapi import Depends
from starlette import status
from starlette.exceptions import HTTPException
from starlette.requests import Request

from auth_lib.dependencies import get_principal
from auth_lib.principal import Principal


class AuthorizationPolicy(ABC):
    @abstractmethod
    async def evaluate(self, principal: Principal, request: Request) -> bool: ...

    async def require(self, principal: Principal, request: Request) -> None:
        if not await self.evaluate(principal, request):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden"
            )

    async def __call__(
        self,
        request: Request,
        principal: Principal = Depends(get_principal),
    ) -> None:
        if not principal:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized"
            )
        await self.require(principal, request)


class ServiceAuthorizationPolicy(AuthorizationPolicy):
    def __init__(self, allowed_services: set[str]):
        self.__allowed_services = allowed_services

    async def evaluate(self, principal: Principal, request: Request) -> bool:
        if not principal.can("kind:service"):
            return False

        for service in self.__allowed_services:
            if principal.can(f"service:{service}"):
                return True

        return False

    @property
    def allowed_services(self) -> set[str]:
        return self.__allowed_services
