"""Fills a template from the saved sections and asks about anything missing."""

from bson import ObjectId
from pydantic import BaseModel, Field

from app.core.auth import CurrentUser
from app.models.content import TITLES, Flag, Header, Kind, ResumeContent, SectionContent
from app.repositories import Store
from app.repositories.base import Doc
from app.services import facts, render
from app.services.ai import Provider, ask_json, one_action, user_data
from app.services.markdown import is_structured, parse
from app.services.sorting import SHAPE

DATED = (Kind.experience, Kind.education, Kind.projects)

SYSTEM = f"""You turn loosely written resume notes into structured data.

Reply with JSON only, in this shape:
{SHAPE}

Rules:
- Return exactly the sections you are given.
- Use only what is written. Never add a number, date, skill, employer, school, link or result.
- Leave a field as "" when it is not given.
- Keep every fact, name, date and number exactly as written."""


HINTS = {
    Kind.objective: "The role you want and what you bring, in one or two sentences",
    Kind.achievements: "Prize, rank or award, and the year",
    Kind.certificates: "Certificate and issuer",
    Kind.activities: "Club, volunteering or position, and the year",
    Kind.languages: "For example, English, Hindi, Telugu",
}


class Question(BaseModel):
    id: str
    section: Kind
    entry: str = ""
    prompt: str
    hint: str = ""


class Structured(BaseModel):
    sections: list[SectionContent] = Field(max_length=20)


def header_of(profile: Doc) -> Header:
    return Header(
        name=profile["full_name"],
        role=profile["target_role"],
        email=profile["email"],
        portfolio_url=profile["portfolio_url"],
        github_url=profile["github_url"],
    )


def questions(sections: dict[Kind, Doc], chosen: list[Kind]) -> list[Question]:
    """Worked out from the saved text, so the same details always give the same questions."""
    asked: list[Question] = []
    for kind in dict.fromkeys(chosen):
        doc = sections.get(kind)
        text = doc["active"]["text"] if doc and doc["active"] else ""
        if not text.strip():
            title = TITLES[kind]
            asked.append(
                Question(
                    id=f"section:{kind.value}",
                    section=kind,
                    prompt="What is your objective?"
                    if kind == Kind.objective
                    else f"Any {title.lower()} to add?",
                    hint=HINTS.get(kind, title),
                )
            )
        elif kind in DATED and is_structured(kind, text):
            for index, entry in enumerate(parse(kind, text).entries):
                if entry.title and not entry.date:
                    asked.append(
                        Question(
                            id=f"date:{kind.value}:{index}",
                            section=kind,
                            entry=entry.title,
                            prompt=f"When was {entry.title}?",
                            hint="For example, June 2026 or 2024 to 2028",
                        )
                    )
    return asked[:12]


async def build_content(
    store: Store,
    provider: Provider,
    user: CurrentUser,
    profile: Doc,
    chosen: list[Kind],
    answers: dict[str, str],
) -> tuple[ResumeContent, list[Flag]]:
    profile_id: ObjectId = profile["_id"]
    saved = await store.sections.all(user, profile_id)
    asked = {q.id: q for q in questions(saved, chosen)}
    answers = {key: text.strip() for key, text in answers.items() if key in asked and text.strip()}

    texts: dict[Kind, str] = {}
    for kind in chosen:
        doc = saved.get(kind)
        if doc and doc["active"] and doc["active"]["text"].strip():
            texts[kind] = doc["active"]["text"]
    for key, answer in answers.items():
        if key.startswith("section:"):
            texts[asked[key].section] = answer

    done = {k: parse(k, t) for k, t in texts.items()}
    loose = {
        k: t
        for k, t in texts.items()
        if f"section:{k.value}" not in answers and not is_structured(k, t)
    }
    flags: list[Flag] = []
    if loose:
        prompt = "\n\n".join(f"Section {k.value}:\n{user_data(t)}" for k, t in loose.items())
        async with one_action(store, user):
            result = await ask_json(provider, SYSTEM, prompt, Structured)
        for section in result.sections:
            if section.kind not in loose or section.empty:
                continue  # keep our own plain reading of the text
            source = loose.pop(section.kind)
            done[section.kind] = section
            flags += facts.check_section(section, source)
            written = "\n".join(
                [*(s for e in section.entries for s in e.strings()), *section.items]
            )
            flags += [
                Flag(kind="not_placed", section=section.kind, text=lost)
                for lost in facts.not_placed(source, written)
            ]

    for key, answer in answers.items():
        if key.startswith("date:"):
            _, kind_name, index = key.split(":")
            done[Kind(kind_name)].entries[int(index)].date = " ".join(answer.split())[:300]

    # The user's own words for an empty section are worth keeping for the next resume.
    for key, answer in answers.items():
        if key.startswith("section:"):
            kind = asked[key].section
            doc = saved.get(kind)
            await store.sections.edit(
                user,
                profile_id,
                kind,
                answer,
                doc["revision"] if doc else 0,
                (doc["last_version"] if doc else 0) + 1,
                source="answer",
            )

    content = ResumeContent(
        header=header_of(profile), sections=[s for s in done.values() if not s.empty]
    )
    return content, flags + render.removed_characters(content)
