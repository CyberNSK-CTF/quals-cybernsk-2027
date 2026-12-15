from starlette.requests import Request

from auth_lib import AuthorizationPolicy, Principal


class UserAuthorizationPolicy(AuthorizationPolicy):
    async def evaluate(self, principal: Principal, request: Request) -> bool:
        return principal.can("kind:user")


require_user = UserAuthorizationPolicy()
