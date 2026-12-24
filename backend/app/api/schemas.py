"""Shapes of requests and replies. Unknown request fields are refused."""

import re
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    SecretStr,
    ValidationInfo,
    field_validator,
)

from app.models.content import TITLES, Flag, Kind, Level
from app.repositories.base import Doc
from app.services.filling import Question
from app.services.latex_text import safe_url
from app.services.reviewing import Result


def _tidy(value: object) -> object:
    return " ".join(value.split()) if isinstance(value, str) else value


def _text(value: str) -> str:
    if "\x00" in value:
        raise ValueError("contains a character that cannot be saved")
    return value.replace("\r\n", "\n").replace("\r", "\n")


def _email(value: str) -> str:
    if not re.fullmatch(r"[^@\s<>\"']+@[^@\s<>\"']+\.[^@\s<>\"'.]+", value):
        raise ValueError("Enter an email address like name@example.com")
    return value


def _web(value: str) -> str:
    if value and (safe_url(value) is None or re.search(r"\s", value)):
        raise ValueError("Enter a web address like example.com")
    return value


Tidy = BeforeValidator(_tidy)
Text = AfterValidator(_text)
Url = Annotated[str, Tidy, Text, AfterValidator(_web), Field(max_length=300)]
SectionText = Annotated[str, Text, Field(max_length=20_000)]
Tex = Annotated[str, Text, Field(min_length=1, max_length=100_000)]
Revision = Annotated[int, Field(ge=0, le=2**31)]


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


# Refused because attackers try these first. Length does most of the work.
COMMON = {
    "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890",
    "11111111", "00000000", "qwerty123", "qwertyuiop", "abcd1234", "iloveyou", "india123",
    "admin123", "welcome1", "87654321", "1q2w3e4r", "asdfghjkl", "sunshine",
}  # fmt: skip


class SignInIn(In):
    email: Annotated[
        str, Tidy, Text, AfterValidator(_email), AfterValidator(str.lower), Field(max_length=320)
    ]
    password: Annotated[SecretStr, Field(min_length=1, max_length=128)]


class SignUpIn(SignInIn):
    @field_validator("password")
    @classmethod
    def strong_enough(cls, value: SecretStr, info: ValidationInfo) -> SecretStr:
        password = value.get_secret_value()
        if len(password) < 8:
            raise ValueError("Use 8 characters or more")
        if password.lower() in COMMON or password.lower() == info.data.get("email"):
            raise ValueError("This password is easy to guess. Choose another")
        return value


class SessionOut(BaseModel):
    token: str
    user_id: str


class ProfileIn(In):
    profile_name: Annotated[str, Tidy, Text, Field(min_length=1, max_length=80)]
    target_role: Annotated[str, Tidy, Text, Field(max_length=120)] = ""
    full_name: Annotated[str, Tidy, Text, Field(min_length=1, max_length=120)]
    email: Annotated[str, Tidy, Text, AfterValidator(_email), Field(max_length=320)]
    portfolio_url: Url = ""
    github_url: Url = ""


class ProfileOut(BaseModel):
    profile_name: str
    target_role: str
    full_name: str
    email: str
    portfolio_url: str
    github_url: str


class MeOut(BaseModel):
    email: str
    profile: ProfileOut | None
    ai_actions_left: int
    ai_actions_per_day: int


class SectionEditIn(In):
    text: SectionText
    revision: Revision


class ApproveIn(In):
    revision: Revision
    text: SectionText | None = None  # set when the user edited the updated version first


class RevisionIn(In):
    revision: Revision


class RestoreIn(In):
    revision: Revision
    version: Annotated[int, Field(ge=1)]


class SortIn(In):
    text: Annotated[str, Text, Field(min_length=1, max_length=40_000)]


class VersionOut(BaseModel):
    text: str
    source: str
    version: int
    saved_at: datetime


class PendingOut(BaseModel):
    text: str
    flags: list[Flag]
    created_at: datetime


class SectionOut(BaseModel):
    kind: Kind
    title: str
    file_name: str
    active: VersionOut | None = None
    pending: PendingOut | None = None
    history: list[VersionOut] = []
    revision: int = 0


class SortOut(BaseModel):
    updated: list[SectionOut]
    not_placed: list[str]


class TemplateOut(BaseModel):
    id: str
    name: str
    description: str = ""
    built_in: bool
    revision: int = 0


class TemplateDetail(TemplateOut):
    preamble: str
    section_order: list[Kind] = []


class TemplateEditIn(In):
    revision: Revision
    name: Annotated[str, Tidy, Text, Field(min_length=1, max_length=80)] | None = None
    preamble: Annotated[str, Text, Field(min_length=1, max_length=60_000)] | None = None


class ResumeIn(In):
    template_id: Annotated[str, Field(min_length=1, max_length=40)]


class ResumeEditIn(In):
    tex: Tex
    revision: Revision
    from_ai: bool = False  # keeps the text from before, so that it can be undone


class Turn(In):
    who: Literal["you", "ai"]
    text: Annotated[str, Text, Field(max_length=2000)]


class AskIn(In):
    revision: Revision
    message: Annotated[str, Tidy, Text, Field(min_length=1, max_length=1000)]
    earlier: Annotated[list[Turn], Field(max_length=6)] = []


class ReviewIn(In):
    revision: Revision
    role: Annotated[str, Tidy, Text, Field(min_length=2, max_length=120)]
    level: Level
    job: Annotated[
        str, Text, AfterValidator(str.strip), Field(max_length=6_000, validate_default=True)
    ] = ""

    @field_validator("job")
    @classmethod
    def needed(cls, value: str, info: ValidationInfo) -> str:
        if info.data.get("level") == "experienced" and len(value) < 40:
            raise ValueError("Paste the job description. Only students and freshers can skip it")
        return value


class ReviewOut(BaseModel):
    role: str
    level: Level
    job: str
    result: Result
    resume_revision: int
    made_at: datetime


class LastReview(BaseModel):
    review: ReviewOut | None


class VersionSummary(BaseModel):
    id: str
    resume_id: str
    template_name: str
    reason: Literal["start", "edit", "change", "fill", "repair", "undo", "restore"]
    saved_at: datetime


class VersionList(BaseModel):
    items: list[VersionSummary]
    has_more: bool


class RestoreVersionIn(In):
    revision: Revision
    version_id: Annotated[str, Field(max_length=40)]


class DraftIn(In):
    text: Annotated[str, Text, Field(max_length=45_000)]


class KeptDraft(BaseModel):
    text: str


class ChangeOut(BaseModel):
    old: str
    new: str


class AskOut(BaseModel):
    reply: str
    tex: str | None
    changes: list[ChangeOut]
    flags: list[Flag]
    pages: int | None


class ResumeSummary(BaseModel):
    id: str
    template_id: str
    template_name: str
    compile_status: Literal["never", "ok", "failed"]
    created_at: datetime
    updated_at: datetime


class SectionPlan(In):
    """Which sections a resume should have, and the order of all of them."""

    level: Level | None = None
    order: Annotated[list[Kind], Field(max_length=20)]
    chosen: Annotated[list[Kind], Field(max_length=20)]

    @field_validator("order", "chosen")
    @classmethod
    def once(cls, value: list[Kind]) -> list[Kind]:
        return list(dict.fromkeys(value))


class LevelIn(In):
    level: Level | None = None


class DraftOut(BaseModel):
    text: str
    flags: list[Flag]


class ResumeOut(ResumeSummary):
    tex: str
    can_undo: bool
    has_working_version: bool
    flags: list[Flag]
    revision: int
    template_order: list[Kind]
    plan: SectionPlan | None


class ResumeList(BaseModel):
    items: list[ResumeSummary]
    has_more: bool


class FillCheckIn(In):
    sections: Annotated[list[Kind], Field(min_length=1, max_length=20)]


class FillCheckOut(BaseModel):
    questions: list[Question]


class FillIn(FillCheckIn):
    revision: Revision
    answers: Annotated[
        dict[
            Annotated[str, Field(max_length=60)],
            Annotated[str, Text, Field(max_length=2_000)],
        ],
        Field(max_length=20),
    ] = {}


class RepairOut(BaseModel):
    resume: ResumeOut
    fixed: bool
    attempts: int
    errors: list[dict[str, Any]]


def section_out(kind: Kind, doc: Doc | None) -> SectionOut:
    base = {"kind": kind, "title": TITLES[kind], "file_name": kind.value.replace("_", "-") + ".md"}
    if not doc:
        return SectionOut.model_validate(base)
    names = ("active", "pending", "history", "revision")
    return SectionOut.model_validate({**base, **{name: doc[name] for name in names}})


def review_out(doc: Doc) -> ReviewOut:
    names = ("role", "level", "job", "result", "resume_revision")
    return ReviewOut.model_validate(
        {**{name: doc[name] for name in names}, "made_at": doc["updated_at"]}
    )


def summary(doc: Doc) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "template_id": doc["template"]["id"],
        "template_name": doc["template"]["name"],
        **{name: doc[name] for name in ("compile_status", "created_at", "updated_at")},
    }


def resume_out(doc: Doc) -> ResumeOut:
    return ResumeOut.model_validate(
        {
            **summary(doc),
            "tex": doc["tex"],
            "can_undo": doc["previous_tex"] is not None,
            "has_working_version": doc["last_good_tex"] is not None,
            "flags": doc["flags"],
            "revision": doc["revision"],
            "template_order": doc["template"]["section_order"],
            "plan": doc.get("plan"),
        }
    )
