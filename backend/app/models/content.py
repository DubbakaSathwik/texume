"""Structured resume content. AI returns this shape; templates are filled from it."""

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints


class Kind(StrEnum):
    objective = "objective"
    projects = "projects"
    experience = "experience"
    education = "education"
    tech_stack = "tech_stack"
    achievements = "achievements"
    certificates = "certificates"
    activities = "activities"
    languages = "languages"
    interests = "interests"
    hobbies = "hobbies"


Level = Literal["student", "experienced"]

TITLES = {
    Kind.objective: "Objective",
    Kind.projects: "Projects",
    Kind.experience: "Experience",
    Kind.education: "Education",
    Kind.tech_stack: "Tech stack",
    Kind.achievements: "Achievements",
    Kind.certificates: "Certificates",
    Kind.activities: "Activities",
    Kind.languages: "Languages",
    Kind.interests: "Interests",
    Kind.hobbies: "Hobbies",
}
ENTRY_KINDS = {Kind.projects, Kind.experience, Kind.education, Kind.certificates}
POINT_KINDS = {Kind.achievements, Kind.activities}  # one bullet point for each item


def _one_line(value: object) -> object:
    if value is None:
        return ""
    return " ".join(value.split()) if isinstance(value, str) else value


Short = Annotated[str, BeforeValidator(_one_line), StringConstraints(max_length=300)]
Line = Annotated[str, BeforeValidator(_one_line), StringConstraints(max_length=1000)]


class Entry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: Short = ""
    subtitle: Short = ""
    date: Short = ""
    link: Short = ""
    points: list[Line] = Field(default_factory=list, max_length=40)

    def strings(self) -> list[str]:
        return [self.title, self.subtitle, self.date, self.link, *self.points]


class SectionContent(BaseModel):
    model_config = ConfigDict(extra="ignore")
    kind: Kind
    entries: list[Entry] = Field(default_factory=list, max_length=60)
    items: list[Line] = Field(default_factory=list, max_length=60)

    @property
    def empty(self) -> bool:
        return not any(any(e.strings()) for e in self.entries) and not any(self.items)


class Header(BaseModel):
    name: str
    role: str = ""
    email: str = ""
    portfolio_url: str = ""
    github_url: str = ""


class ResumeContent(BaseModel):
    header: Header
    sections: list[SectionContent] = []


class Flag(BaseModel):
    """Something the user should look at before trusting the text."""

    kind: str  # "not_in_your_text", "not_placed" or "removed_characters"
    section: Kind | None = None
    text: str
    values: list[str] = []
