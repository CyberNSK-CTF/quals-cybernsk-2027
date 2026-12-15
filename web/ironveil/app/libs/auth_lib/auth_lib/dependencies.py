import logging
from typing import Optional
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jwt import InvalidTokenError

from auth_lib.jwt_handle import (
    JWT_SECRET,
    SERVICE_SECRET,
    decode_service_token,
    decode_token,
)
from auth_lib.principal import Principal, ServicePrincipal, UserPrincipal
from auth_lib.role import UserRole
from auth_lib.service_token import SERVICE_NAME

bearer_scheme = HTTPBearer(auto_error=False)

logger = logging.getLogger(__name__)


def _authenticate_user(token: str) -> Optional[Principal]:
    if not JWT_SECRET:
        return None

    try:
        payload = decode_token(token, expected_type="access")

        return UserPrincipal(
            user_id=UUID(payload["sub"]), role=UserRole(payload["role"])
        )
    except (InvalidTokenError, KeyError, ValueError) as e:
        logger.debug(e)
        return None


def _authenticate_service(token: str) -> Optional[Principal]:
    if not SERVICE_SECRET or not SERVICE_NAME:
        return None

    try:
        payload = decode_service_token(token, audience=SERVICE_NAME)

        return ServicePrincipal(service_name=payload["sub"], scope=payload["scope"])
    except InvalidTokenError as e:
        logger.debug(e)
        return None


def get_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> Optional[Principal]:
    if not credentials:
        return None

    return _authenticate_user(credentials.credentials) or _authenticate_service(
        credentials.credentials
    )
