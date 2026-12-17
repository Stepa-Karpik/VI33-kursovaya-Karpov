from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import Path
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, model_validator

RecordId = Annotated[int, Path(gt=0, le=2147483647)]
Role = Literal["client", "manager", "admin"]
Kind = Literal["application", "claim", "complaint", "appeal"]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
Long = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=3000)]
Password = Annotated[str, Field(min_length=12, max_length=128)]
Money = Annotated[Decimal, Field(gt=0, le=10000000, decimal_places=2, allow_inf_nan=False)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Credentials(Input):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class Registration(Credentials):
    name: Short
    password: Password


class StaffInput(Registration):
    role: Role


class ChangePassword(Input):
    current: str = Field(min_length=1, max_length=128)
    password: Password


class Access(Input):
    role: Role
    active: bool = Field(strict=True)


class ProductInput(Input):
    name: Short
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=5, max_length=300)
    ]
    icon: Literal["home", "car", "plane", "shield"]
    rate: Decimal = Field(ge=0.01, le=10, decimal_places=2)
    risk: Decimal = Field(ge=0.1, le=5, decimal_places=2)
    visible: bool = Field(strict=True)
    version: int = Field(ge=0, default=0)


class Quote(Input):
    product_id: int = Field(gt=0, le=2147483647)
    insured: int = Field(ge=10000, le=10000000, strict=True)
    months: Literal[3, 6, 12]


class FileInput(Input):
    name: str = Field(min_length=1, max_length=100)
    data: str = Field(min_length=4, max_length=5600000)


class Attachments(Input):
    files: list[FileInput] = Field(default_factory=list, max_length=3)


class Application(Quote, Attachments):
    kind: Literal["application"]
    location: Short
    version: int = Field(gt=0)


class Incident(Attachments):
    kind: Literal["claim"]
    policy_id: int = Field(gt=0, le=2147483647)
    location: Short
    occurred: date
    message: Long


class Feedback(Attachments):
    kind: Literal["complaint", "appeal"]
    parent: int | None = Field(gt=0, le=2147483647, default=None)
    message: Long


Submission = Annotated[Application | Incident | Feedback, Field(discriminator="kind")]


class Version(Input):
    version: int = Field(gt=0)


class Supplement(Version, Attachments):
    message: str = Field(max_length=1000, default="")


class Decision(Version):
    action: Literal["approve", "reject", "request", "resolve", "reopen"]
    message: Long
    payout: Money | None = None
    deadline: date | None = None
    verified: bool = Field(strict=True, default=False)

    @model_validator(mode="after")
    def check_deadline(self):
        if (self.action == "request") != (self.deadline is not None):
            raise ValueError("Срок нужен только для запроса документов")
        return self
