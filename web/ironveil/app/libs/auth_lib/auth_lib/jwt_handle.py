import os
from datetime import timedelta, datetime, UTC
from typing import Any, Optional
from uuid import UUID, uuid4

import jwt
from jwt import InvalidTokenError

from auth_lib.role import UserRole

JWT_SECRET = os.getenv("JWT_SECRET")
SERVICE_SECRET = os.getenv("SERVICE_SECRET")

ALGORITHM = "HS256"

ACCESS_TTL = timedelta(minutes=15)
REFRESH_TTL = timedelta(days=7)


def encode_token(payload: dict[str, Any]) -> str:
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def decode_token(token: str, expected_type: Optional[str] = "access") -> dict[str, Any]:
    payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])

    if expected_type and payload.get("type") != expected_type:
        raise InvalidTokenError(
            f"Expected type {expected_type} but received type {payload.get('type')}"
        )

    return payload


def create_jwt(user_id: UUID, username: str, role: UserRole) -> tuple[str, str]:
    now = datetime.now(UTC)

    access_payload = {
        "sub": str(user_id),
        "username": str(username),
        "role": role.value,
        "iat": now,
        "nbf": now,
        "exp": now + ACCESS_TTL,
        "type": "access",
        "jti": str(uuid4()),
    }
    access_token = encode_token(access_payload)

    refresh_payload = {
        "sub": str(user_id),
        "iat": now,
        "nbf": now,
        "exp": now + REFRESH_TTL,
        "type": "refresh",
        "jti": str(uuid4()),
    }
    refresh_token = encode_token(refresh_payload)

    return access_token, refresh_token


def encode_service_token(payload: dict[str, Any]) -> str:
    return jwt.encode(payload, SERVICE_SECRET, algorithm=ALGORITHM)


def decode_service_token(token: str, audience: str) -> dict[str, Any]:
    payload = jwt.decode(
        token,
        SERVICE_SECRET,
        algorithms=[ALGORITHM],
        audience=audience,
        options={"require": ["sub", "aud", "exp", "scope"]},
    )

    if payload.get("type") != "service":
        raise InvalidTokenError(
            f"Expected type service but received type {payload.get('type')}"
        )

    return payload
