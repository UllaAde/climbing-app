from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator
from base64 import b64decode
from binascii import Error

class AuthRequest(BaseModel):
    email: EmailStr
    password: str = Field(max_length=1024)

class FavoriteRequest(BaseModel):
    event_id: int


class ForumReplyRequest(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class ForumTopicRequest(ForumReplyRequest):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    category: Literal["Climbing areas", "Equipment", "Trip planning", "General"]


class ProfileRequest(BaseModel):
    display_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] = ""
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    avatar: str | None = Field(default=None, max_length=262167)

    @field_validator("avatar")
    @classmethod
    def validate_avatar(cls, value):
        if value is None:
            return None
        prefix = "data:image/jpeg;base64,"
        try:
            image = b64decode(value.removeprefix(prefix), validate=True)
        except (Error, ValueError):
            image = b""
        if not (value.startswith(prefix) and image.startswith(b"\xff\xd8\xff") and image.endswith(b"\xff\xd9")):
            raise ValueError("Choose a valid profile photo.")
        return value


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(max_length=1024)
    new_password: str = Field(max_length=20)
