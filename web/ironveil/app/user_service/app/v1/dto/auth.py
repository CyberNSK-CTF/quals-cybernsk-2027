import re

from pydantic import BaseModel, Field, field_validator


class LoginForm(BaseModel):
    username: str = Field(
        min_length=3,
        max_length=32,
        pattern=r"^[a-zA-Z0-9_]+$",
        description="Username must contain only letters, numbers and underscore",
    )
    password: str = Field(
        min_length=8,
        max_length=128,
        description="Password must be at least 8 characters",
    )

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        return v


class RegisterResponse(BaseModel):
    message: str
    totp_secret: str
    totp_uri: str
