"""Suggests which sections a resume should have, and drafts an objective. The person decides."""

from pydantic import BaseModel, Field

from app.models.content import TITLES, Flag, Kind, Level
from app.services import facts
from app.services.ai import AIBadOutput, Provider, ask_json, user_data

WHO = {
    "student": "a student or fresher with little work experience",
    "experienced": "someone with work experience",
    None: "someone who has not said whether they are a student or experienced",
}

SUGGEST = f"""You advise a person on which sections their one-page resume should have.

Reply with JSON only, in this shape:
{{"sections": [{{"kind": "projects", "why": ""}}], "leave_out": [{{"kind": "hobbies", "why": ""}}],
"tip": ""}}

The kinds are: {", ".join(kind.value for kind in Kind)}.
objective is two or three sentences about the person's goal. tech_stack is their skills.
activities are clubs, volunteering and positions of responsibility.

Rules:
- "sections" is what the resume should have, from top to bottom, the strongest first.
- Judge by what they wrote. Keep every section with useful content.
- Never leave out education.
- An empty section may be included if it would help and they can likely fill it.
- "leave_out" is for sections that are empty or add little. Name each kind once in total.
- Each why is one short, plain sentence. tip is one sentence on what to improve first.
- Never claim that the person has done something that is not in their text."""

DRAFT = """You write the objective at the top of a person's resume.

Reply with JSON only: {"text": ""}

Rules:
- Two sentences, at most 45 words, without "I" or "my".
- Say what role they look for and what they bring, using only facts from their text.
- Never add a skill, number, employer, school, year of experience or result that is not there.
- Do not say that a skill was used in a project or job unless the text says so.
- Plain words. No praise and no buzzwords, such as "extensive", "proven", "strong", "proficient",
  "passionate" or "results-driven"."""


class Reason(BaseModel):
    kind: Kind
    why: str = Field(default="", max_length=400)


class Suggestion(BaseModel):
    sections: list[Reason] = Field(min_length=1, max_length=20)
    leave_out: list[Reason] = Field(default=[], max_length=20)
    tip: str = Field(default="", max_length=600)


class Draft(BaseModel):
    text: str = Field(min_length=20, max_length=900)


def _about(role: str, level: Level | None, texts: dict[Kind, str]) -> str:
    known = "\n\n".join(f"{TITLES[k]} ({k.value}):\n{t[:1500]}" for k, t in texts.items())
    person = f"The resume is for {WHO[level]}."
    return f"{person}\n\n{user_data(f'Target role: {role or "not given"}\n\n{known}')}"


async def suggest(
    provider: Provider, role: str, level: Level | None, texts: dict[Kind, str]
) -> Suggestion:
    empty = ", ".join(kind.value for kind in Kind if kind not in texts)
    prompt = f"{_about(role, level, texts)}\n\nSections that are still empty: {empty or 'none'}."
    found = await ask_json(provider, SUGGEST, prompt, Suggestion)
    keep = {reason.kind: reason for reason in reversed(found.sections)}
    if Kind.education in texts and Kind.education not in keep:
        keep[Kind.education] = Reason(kind=Kind.education)
    order = list(dict.fromkeys([*(r.kind for r in found.sections), *keep]))
    drop = {r.kind: r for r in reversed(found.leave_out) if r.kind not in keep}
    return Suggestion(
        sections=[keep[kind] for kind in order],
        leave_out=[drop[kind] for kind in Kind if kind in drop],
        tip=found.tip,
    )


async def draft_objective(
    provider: Provider, role: str, level: Level | None, texts: dict[Kind, str]
) -> tuple[str, list[Flag]]:
    draft = await ask_json(provider, DRAFT, _about(role, level, texts), Draft)
    text = " ".join(draft.text.split())
    if not text:
        raise AIBadOutput("empty objective")
    values = facts.unknown_values(text, "\n".join([role, *texts.values()]), every_word=False)
    flag = Flag(kind="not_in_your_text", section=Kind.objective, text=text, values=values)
    return text, [flag] if values else []
