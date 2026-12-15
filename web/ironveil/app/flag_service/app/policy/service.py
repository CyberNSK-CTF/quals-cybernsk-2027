from starlette import status
from starlette.exceptions import HTTPException
from starlette.requests import Request

from auth_lib import Principal, ServiceAuthorizationPolicy


class FlagServicePolicy(ServiceAuthorizationPolicy):
    async def require(self, principal: Principal, request: Request) -> None:
        if not await self.evaluate(principal, request):
            allowed = ", ".join(sorted(self.allowed_services))
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"flag is only available to service: {allowed}",
            )


require_flag = FlagServicePolicy({"flag"})
