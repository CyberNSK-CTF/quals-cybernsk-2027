from pydantic import BaseModel, Field


class EnrollRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)


class EnrollResponse(BaseModel):
    secret: str
    uri: str


class VerifyRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    code: str = Field(min_length=6, max_length=8)


class VerifyResponse(BaseModel):
    valid: bool
