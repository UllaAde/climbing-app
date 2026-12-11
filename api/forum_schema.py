from os import getenv
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

Category = Literal[
    "Route Beta & Spray", "Gear & Shoes", "Training & Injury Prevention",
    "Partner Finder", "Trip Reports", "General",
]
Discipline = Literal["Bouldering", "Sport", "Trad", "Multipitch", "Indoor"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
IMAGE_LIMIT = 350_000
MAX_RECORD_ID = 2**53 - 1


class Post(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    area_id: int | None = Field(default=None, gt=0, le=MAX_RECORD_ID)
    photo: str | None = Field(default=None, max_length=IMAGE_LIMIT * 4 // 3 + 4)
    remove_photo: bool = False


class Reply(Post):
    quote_id: int | None = Field(default=None, gt=0, le=MAX_RECORD_ID)


class Partner(BaseModel):
    timeframe: ShortText
    status: Literal["Open", "Partner Found"] = "Open"


class Topic(Post):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    category: Category
    discipline: Discipline | None = None
    grade: ShortText | None = None
    location: ShortText | None = None
    partner: Partner | None = None

    @model_validator(mode="after")
    def validate_partner(self):
        if self.category == "Partner Finder":
            if not all((self.partner, self.discipline, self.grade, self.location)):
                raise ValueError("Partner Finder requires a timeframe, location, style and grade range.")
        elif self.partner:
            raise ValueError("Partner details are only available in Partner Finder.")
        return self


class Toggle(BaseModel):
    enabled: bool


class ReadPosition(BaseModel):
    revision: int = Field(ge=0)


class AcceptedReply(BaseModel):
    reply_id: int | None = Field(gt=0, le=MAX_RECORD_ID)


class Report(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=500)]


def is_moderator(user_id):
    return str(user_id) in {value.strip() for value in getenv("FORUM_MODERATOR_IDS", "").split(",")}
