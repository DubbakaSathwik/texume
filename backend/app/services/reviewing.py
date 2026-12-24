"""Three AI services review a resume on their own, then one more answer reviews the reviews.

The score is an AI estimate. No real ATS is involved, and the screens say so.
"""

import asyncio
import logging
import re
from typing import Literal

from pydantic import BaseModel, Field

from app.models.content import Level
from app.services import facts
from app.services.ai import AIBadOutput, AIUnavailable, Provider, ask_json, user_data

log = logging.getLogger("texume.review")

NAMES = {"gemini": "Gemini", "groq": "Groq", "nvidia": "NVIDIA"}
MAX_RESUME = 8_000  # letters that fit Groq's limit together with the job description
SECONDS = 100  # for one service, tries included

EMAIL = re.compile(r"[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}")
LINK = re.compile(
    r"(?:https?://|www\.)\S{1,300}"
    r"|\b[\w-]{1,63}\.(?:com|in|io|dev|org|net|me|app)\b\S{0,200}",
    re.I,
)
PHONE = re.compile(r"(?<![\w-])\+?\d(?:[\s().-]{0,2}\d){9,13}(?![\w-])")

LISTS = ("strengths", "layout", "missing", "fix_first")

SHARED = """
Rules:
- score is a whole number from 0 to 100. 50 is an average resume, 70 is good, 85 or more is rare.
  Judge what is there. Do not be kind.
- Every point is one short, plain sentence that names the exact part of the resume it is about.
- Never invent a fact about the person. When you advise adding a skill, tool or result, always say
  "if you have used it" or name a way to learn it first. They must never claim something untrue.
- [name], [email], [phone] and [link] stand for real details that were hidden, and count as present.
- Use only plain text, without Markdown."""

REVIEW = f"""You review a resume the way an applicant tracking system and a recruiter would.

Reply with JSON only, in this shape:
{{"score": 0, "summary": "", "strengths": [""], "layout": [""], "missing": [""],
"missing_words": [""], "fix_first": [""]}}

- summary: two sentences on how well it fits the role.
- strengths: 2 to 4 points.
- layout: 1 to 4 points on order, length, headings and how easily software can read it.
- missing: 1 to 4 things a recruiter would look for and not find.
- missing_words: up to 12 skills or terms of the job description, or of the usual advert for the
  role when there is none, that the resume does not contain. Single terms, not sentences.
- fix_first: 2 to 4 changes, the most useful first.
{SHARED}"""

FINAL = f"""You are given separate reviews of one resume by other reviewers. Review the reviews.

Reply with JSON only, in this shape:
{{"score": 0, "summary": "", "agree": [""], "differ": [""], "fix_first": [""]}}

- score: the fair score after weighing them. Trust points that name real parts of the resume more.
- summary: two or three sentences that say where the resume stands for this role.
- agree: 2 to 4 points that most reviewers make.
- differ: 0 to 3 points where they disagree, and who seems right.
- fix_first: 3 to 5 changes, the most useful first.
- Call the reviewers by their names.
{SHARED}"""


class Review(BaseModel):
    score: int = Field(ge=0, le=100)
    summary: str = Field(max_length=1000)
    strengths: list[str] = Field(default=[], max_length=10)
    layout: list[str] = Field(default=[], max_length=10)
    missing: list[str] = Field(default=[], max_length=10)
    missing_words: list[str] = Field(default=[], max_length=30)
    fix_first: list[str] = Field(default=[], max_length=10)


class Final(BaseModel):
    score: int = Field(ge=0, le=100)
    summary: str = Field(max_length=1500)
    agree: list[str] = Field(default=[], max_length=10)
    differ: list[str] = Field(default=[], max_length=10)
    fix_first: list[str] = Field(default=[], max_length=10)


class Check(BaseModel):
    """Something measured in the PDF, not judged by AI."""

    name: str
    ok: bool
    note: str


class Reviewed(BaseModel):
    service: Literal["gemini", "groq", "nvidia"]
    review: Review | None  # None when the service gave no usable answer


class Result(BaseModel):
    checks: list[Check]
    reviews: list[Reviewed]
    final: Final | None  # None when fewer than two services answered


def measure(pages: list[str], tex: str) -> list[Check]:
    text = "\n".join(pages)
    words = len(text.split())
    columns = r"\begin{resumesidebar}" in tex
    count = len(pages)
    return [
        Check(
            name="Length",
            ok=count == 1 or (count == 2 and words > 500),
            note=f"{count} {'page' if count == 1 else 'pages'}, {words} words",
        ),
        Check(
            name="Email",
            ok=bool(EMAIL.search(text)),
            note="Found" if EMAIL.search(text) else "Not found",
        ),
        Check(
            name="Phone",
            ok=bool(PHONE.search(text)),
            note="Found" if PHONE.search(text) else "Not found",
        ),
        Check(
            name="Columns",
            ok=not columns,
            note="Two columns. Some software mixes them up" if columns else "One column",
        ),
        Check(
            name="Readable text",
            ok=words >= 60,
            note="Software can read it" if words >= 60 else "Very little text was found",
        ),
    ]


def hide(text: str, name: str) -> str:
    """Contact details are not needed for a review, so they are not sent."""
    text = PHONE.sub("[phone]", LINK.sub("[link]", EMAIL.sub("[email]", text)))
    return re.sub(re.escape(name), "[name]", text, flags=re.I) if name.strip() else text


def _about(role: str, level: Level, job: str) -> str:
    who = {
        "student": "a student or fresher. Do not expect work experience",
        "experienced": "someone with work experience",
    }[level]
    advert = f"Job description:\n{user_data(job)}" if job else "There is no job description."
    return f"The person is {who}.\nRole they want:\n{user_data(role)}\n\n{advert}"


def _tidy(items: list[str]) -> list[str]:
    return [" ".join(item.split())[:400] for item in items if item.strip()]


def _clean(review: Review, resume: str) -> Review:
    """Drops a "missing" word that is in the resume after all."""
    known = " ".join(facts.words(resume))
    missing = [
        word
        for word in dict.fromkeys(_tidy(review.missing_words))
        if f" {' '.join(facts.words(word))} " not in f" {known} "
    ]
    lists = {name: _tidy(getattr(review, name)) for name in LISTS}
    return review.model_copy(update={**lists, "missing_words": missing[:12]})


async def _one(service: Provider, name: str, prompt: str, resume: str) -> Review | None:
    try:
        async with asyncio.timeout(SECONDS):
            return _clean(await ask_json(service, REVIEW, prompt, Review), resume)
    except (AIUnavailable, AIBadOutput, TimeoutError) as error:
        log.warning("review service=%s gave no answer: %s", name, type(error).__name__)
        return None


def _told(name: str, review: Review) -> str:
    parts = [f"Reviewer {name}: score {review.score}. {review.summary}"]
    for label in LISTS:
        parts += [f"- {label}: {item}" for item in getattr(review, label)[:4]]
    return "\n".join(parts)


async def _final(provider: Provider, about: str, reviews: dict[str, Review]) -> Final | None:
    told = "\n\n".join(_told(NAMES[name], review) for name, review in reviews.items())
    try:
        async with asyncio.timeout(SECONDS):
            final = await ask_json(
                provider, FINAL, f"{about}\n\nReviews:\n{user_data(told)}", Final
            )
    except (AIUnavailable, AIBadOutput, TimeoutError) as error:
        log.warning("the final review failed: %s", type(error).__name__)
        return None
    scores = [review.score for review in reviews.values()]
    return Final(
        score=min(max(final.score, min(scores)), max(scores)),  # never outside what they said
        summary=final.summary,
        agree=_tidy(final.agree),
        differ=_tidy(final.differ),
        fix_first=_tidy(final.fix_first),
    )


async def review(
    provider: Provider, pages: list[str], tex: str, name: str, role: str, level: Level, job: str
) -> Result:
    checks = measure(pages, tex)
    resume = hide("\n".join(pages), name)[:MAX_RESUME]
    measured = "; ".join(f"{check.name}: {check.note}" for check in checks)
    about = _about(role, level, hide(job, name))
    prompt = f"{about}\n\nMeasured in the PDF: {measured}.\n\nResume:\n{user_data(resume)}"
    services = provider.reviewers()
    answers = await asyncio.gather(
        *(_one(service, key, prompt, resume) for key, service in services.items())
    )
    found = dict(zip(services, answers, strict=True))
    good = {key: answer for key, answer in found.items() if answer}
    if not good:
        raise AIUnavailable("no service gave a review")
    return Result(
        checks=checks,
        reviews=[Reviewed.model_validate({"service": key, "review": found[key]}) for key in found],
        final=await _final(provider, about, good) if len(good) > 1 else None,
    )
