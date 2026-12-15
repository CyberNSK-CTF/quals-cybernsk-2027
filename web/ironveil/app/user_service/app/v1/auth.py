import logging

from fastapi import APIRouter, Depends, Form, HTTPException, Cookie
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import ValidationError
from starlette import status
from starlette.requests import Request
from starlette.responses import Response

from app.dependency.limiter import ip_limiter
from app.policy import require_user
from app.service.auth import (
    REFRESH_TTL_SECONDS,
    AuthService,
    InvalidCredentialsException,
    InvalidRefreshTokenException,
    InvalidRegistrationDataException,
    TOTPEnrollmentException,
    UserAlreadyExistsException,
    get_auth_service,
)
from app.v1.dto.auth import LoginForm, RegisterResponse

router = APIRouter(prefix="/auth", tags=["Auth"])

logger = logging.getLogger(__name__)

REFRESH_COOKIE_PATH = "/api/v1/auth"


def _set_refresh_cookie(response: Response, refresh: str) -> None:
    response.set_cookie(
        key="refresh_token",
        value=refresh,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=REFRESH_TTL_SECONDS,
        path=REFRESH_COOKIE_PATH,
    )


@router.post(
    "/register",
    summary="Регистрация пользователя",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
)
@ip_limiter.limit("10/second")
async def register(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    auth_service: AuthService = Depends(get_auth_service),
):
    try:
        form = LoginForm(username=form_data.username, password=form_data.password)
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=[err["msg"] for err in e.errors()],
        )

    try:
        secret, uri = await auth_service.register_user(
            username=form.username, password=form.password
        )
    except InvalidRegistrationDataException as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except UserAlreadyExistsException as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except TOTPEnrollmentException as e:
        logger.error(e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e)
        )
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return RegisterResponse(
        message="User successfully registered", totp_secret=secret, totp_uri=uri
    )


@router.post(
    "/login",
    summary="Получение JWT + Refresh Token",
    status_code=status.HTTP_200_OK,
)
@ip_limiter.limit("30/second")
async def login(
    request: Request,
    response: Response,
    auth_service: AuthService = Depends(get_auth_service),
    form_data: OAuth2PasswordRequestForm = Depends(),
    code: str = Form(...),
):
    try:
        access, refresh = await auth_service.login_user(
            username=form_data.username, password=form_data.password, code=code
        )
    except InvalidCredentialsException as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    _set_refresh_cookie(response, refresh)

    return {"access_token": access, "token_type": "bearer"}


@router.post(
    "/logout",
    summary="Отзывает Refresh Token",
    status_code=status.HTTP_200_OK,
)
@ip_limiter.limit("30/second")
async def logout(
    request: Request,
    response: Response,
    _: None = Depends(require_user),
    refresh_token: str | None = Cookie(default=None),
    auth_service: AuthService = Depends(get_auth_service),
):
    try:
        await auth_service.logout(refresh_token)
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    response.delete_cookie(key="refresh_token", path=REFRESH_COOKIE_PATH)

    return {"message": "Logged out"}


@router.post(
    "/refresh",
    summary="Обновляет JWT по Refresh Token",
    status_code=status.HTTP_200_OK,
)
@ip_limiter.limit("5/second")
async def refresh(
    request: Request,
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    auth_service: AuthService = Depends(get_auth_service),
):
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Refresh token missing"
        )

    try:
        new_access, new_refresh = await auth_service.refresh_tokens(refresh_token)
    except InvalidRefreshTokenException as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    except Exception as e:
        logger.error(e)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)

    _set_refresh_cookie(response, new_refresh)

    return {"access_token": new_access, "token_type": "bearer"}
