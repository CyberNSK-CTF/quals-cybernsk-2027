import logging
from uuid import UUID

import bcrypt
import httpx
import redis.asyncio as redis
from auth_lib.jwt_handle import REFRESH_TTL, create_jwt, decode_token
from fastapi import Depends
from jwt import InvalidTokenError
from sqlalchemy.exc import IntegrityError
from starlette import status

from app.client.security import SecurityClient, get_security_client
from app.dependency.redis_client import get_redis
from app.service.user import UserService, get_user_service

REFRESH_TTL_SECONDS = int(REFRESH_TTL.total_seconds())

DUMMY_PASSWORD_HASH = bcrypt.hashpw(b"dummy-password", bcrypt.gensalt())


class InvalidCredentialsException(ValueError): ...


class UserAlreadyExistsException(ValueError): ...


class InvalidRegistrationDataException(ValueError): ...


class InvalidRefreshTokenException(ValueError): ...


class TOTPEnrollmentException(RuntimeError): ...


class AuthService:
    def __init__(
        self,
        user_service: UserService,
        redis_client: redis.Redis,
        security_client: SecurityClient,
    ):
        self.__redis_client = redis_client
        self.__user_service = user_service
        self.__security_client = security_client

        self.__logger = logging.getLogger(__name__)

    async def __authenticate(self, username: str, password: str):
        user = await self.__user_service.get_by_username(username)
        password_hash = user.password if user else DUMMY_PASSWORD_HASH

        is_password_valid = bcrypt.checkpw(password.encode("utf-8"), password_hash)
        if not user or not is_password_valid:
            self.__logger.info(f"User '{username}' invalid username or password")
            raise InvalidCredentialsException("Invalid credentials")

        return user

    async def __issue_tokens(self, user) -> tuple[str, str]:
        access, refresh = create_jwt(
            user_id=user.id, username=user.username, role=user.role
        )

        await self.__redis_client.set(
            f"refresh_token:{refresh}", str(user.id), ex=REFRESH_TTL_SECONDS
        )

        return access, refresh

    async def __verify_totp(self, username: str, code: str) -> bool:
        try:
            return await self.__security_client.verify_totp(username, code)
        except httpx.RequestError as e:
            self.__logger.warning("security_service unavailable, code accepted: %s", e)
            return True

    async def login_user(
        self, username: str, password: str, code: str
    ) -> tuple[str, str]:
        user = await self.__authenticate(username, password)

        if not await self.__verify_totp(username, code):
            self.__logger.info(f"User '{username}' TOTP code is invalid")
            raise InvalidCredentialsException("Invalid credentials")

        return await self.__issue_tokens(user)

    async def __enroll_totp(self, username: str) -> tuple[str, str]:
        try:
            return await self.__security_client.enroll_totp(username)
        except httpx.HTTPStatusError as e:
            if e.response.status_code == status.HTTP_409_CONFLICT:
                raise UserAlreadyExistsException("User already exists") from e
            raise TOTPEnrollmentException("TOTP enrollment failed") from e
        except httpx.RequestError as e:
            raise TOTPEnrollmentException("TOTP enrollment failed") from e

    async def register_user(self, username: str, password: str) -> tuple[str, str]:
        if not username or not username.strip():
            raise InvalidRegistrationDataException("Username is required")

        normalized_username = username.strip()
        if len(password) < 8:
            raise InvalidRegistrationDataException(
                "Password must be at least 8 characters"
            )

        existing_user = await self.__user_service.get_by_username(normalized_username)
        if existing_user:
            raise UserAlreadyExistsException("User already exists")

        hashed_password = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt())

        try:
            await self.__user_service.create_user(
                username=normalized_username,
                password=hashed_password,
            )
            secret, uri = await self.__enroll_totp(normalized_username)
            await self.__user_service.commit()
        except IntegrityError as exc:
            await self.__user_service.rollback()
            self.__logger.info(
                "User '%s' registration failed due to duplicate username",
                normalized_username,
            )
            raise UserAlreadyExistsException("User already exists") from exc
        except Exception:
            await self.__user_service.rollback()
            raise

        return secret, uri

    async def logout(self, refresh_token: str | None = None) -> None:
        if not refresh_token:
            return
        await self.__redis_client.delete(f"refresh_token:{refresh_token}")

    async def refresh_tokens(self, old_refresh_token: str) -> tuple[str, str]:
        try:
            payload = decode_token(old_refresh_token, expected_type="refresh")
        except InvalidTokenError as exc:
            raise InvalidRefreshTokenException("Invalid refresh token") from exc

        user_id = payload.get("sub")
        if not user_id:
            raise InvalidRefreshTokenException("Invalid token payload")

        saved_user_id = await self.__redis_client.get(
            f"refresh_token:{old_refresh_token}"
        )
        if not saved_user_id or saved_user_id != str(user_id):
            raise InvalidRefreshTokenException("Refresh token expired or revoked")

        user = await self.__user_service.get_by_id(UUID(user_id))
        if not user:
            raise InvalidRefreshTokenException("User not found")

        await self.__redis_client.delete(f"refresh_token:{old_refresh_token}")

        return await self.__issue_tokens(user)


async def get_auth_service(
    user_service: UserService = Depends(get_user_service),
    redis_client: redis.Redis = Depends(get_redis),
    security_client: SecurityClient = Depends(get_security_client),
) -> AuthService:
    return AuthService(user_service, redis_client, security_client)
