from pydantic import BaseModel


class FlagResponse(BaseModel):
    flag: str
