from starlette.requests import Request

from auth_lib import AuthorizationPolicy, Principal


class AdminAuthorizationPolicy(AuthorizationPolicy):
    async def evaluate(self, principal: Principal, request: Request) -> bool:
        return principal.can("kind:admin")


require_admin = AdminAuthorizationPolicy()
