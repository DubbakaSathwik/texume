from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request, Response

from app.api.deps import (
    AI_PER_MINUTE,
    COMPILES_PER_MINUTE,
    REVIEWS_PER_MINUTE,
    CompilerDep,
    ProfileDep,
    ProviderDep,
    StoreDep,
)
from app.api.schemas import (
    AskIn,
    AskOut,
    ChangeOut,
    FillCheckIn,
    FillCheckOut,
    FillIn,
    LastReview,
    LevelIn,
    RepairOut,
    RestoreVersionIn,
    ResumeEditIn,
    ResumeIn,
    ResumeList,
    ResumeOut,
    ResumeSummary,
    ReviewIn,
    ReviewOut,
    RevisionIn,
    SectionPlan,
    resume_out,
    review_out,
    summary,
)
from app.api.templates import find
from app.core.auth import CurrentUser, User, limit
from app.core.errors import AppError, conflict, not_found
from app.models.content import ResumeContent
from app.repositories import Store
from app.repositories.base import Doc
from app.services import render
from app.services.advising import Suggestion, suggest
from app.services.ai import one_action
from app.services.asking import ask as ask_ai
from app.services.filling import build_content, header_of, questions
from app.services.picture import pdf_pages
from app.services.repair import repair as repair_tex
from app.services.reviewing import review as review_resume

MAX_RESUMES = 50
MAX_TEX = 100_000
router = APIRouter(prefix="/resumes")


async def _load(store: Store, user: CurrentUser, resume_id: str) -> Doc:
    doc = await store.resumes.get(user, resume_id)
    if not doc:
        raise not_found("That resume")
    return doc


async def _load_at(store: Store, user: CurrentUser, resume_id: str, revision: int) -> Doc:
    doc = await _load(store, user, resume_id)
    if doc["revision"] != revision:
        raise conflict()
    return doc


async def _save(store: Store, user: CurrentUser, doc: Doc, reason: str, changes: Doc) -> ResumeOut:
    """Saves a change of the text, and keeps it in the history."""
    saved = await store.resumes.update(user, str(doc["_id"]), doc["revision"], changes)
    if not saved:
        raise conflict()
    await store.versions.record(user, doc["_id"], doc["tex"], saved, reason)
    return resume_out(saved)


@router.get("")
async def list_resumes(
    user: User,
    store: StoreDep,
    page: Annotated[int, Query(ge=1, le=100)] = 1,
    size: Annotated[int, Query(ge=1, le=50)] = 20,
) -> ResumeList:
    docs = await store.resumes.page(user, (page - 1) * size, size + 1)
    items = [ResumeSummary.model_validate(summary(doc)) for doc in docs[:size]]
    return ResumeList(items=items, has_more=len(docs) > size)


@router.post("", status_code=201)
async def create_resume(
    body: ResumeIn, user: User, store: StoreDep, profile: ProfileDep
) -> ResumeOut:
    if await store.resumes.count(user) >= MAX_RESUMES:
        raise AppError(409, "too_many_resumes", "Delete a resume first. The limit is 50.")
    template = await find(store, user, body.template_id)
    content = ResumeContent(header=header_of(profile))
    doc = await store.resumes.create(
        user,
        {
            "profile_id": profile["_id"],
            "template": template.model_dump(
                mode="json", include={"id", "name", "preamble", "section_order"}
            ),
            "content": content.model_dump(mode="json"),
            "tex": render.render(template.preamble, content),
            "previous_tex": None,
            "last_good_tex": None,
            "compile_status": "never",
            "flags": [],
        },
    )
    return resume_out(doc)


@router.get("/{resume_id}")
async def get_resume(resume_id: str, user: User, store: StoreDep) -> ResumeOut:
    return resume_out(await _load(store, user, resume_id))


@router.put("/{resume_id}")
async def save_resume(resume_id: str, body: ResumeEditIn, user: User, store: StoreDep) -> ResumeOut:
    doc = await _load_at(store, user, resume_id, body.revision)
    status = doc["compile_status"] if doc["tex"] == body.tex else "never"
    changes: Doc = {"tex": body.tex, "compile_status": status}
    if body.from_ai and body.tex != doc["tex"]:
        changes["previous_tex"] = doc["tex"]
    return await _save(store, user, doc, "change" if body.from_ai else "edit", changes)


@router.delete("/{resume_id}", status_code=204)
async def delete_resume(resume_id: str, user: User, store: StoreDep) -> None:
    if not await store.resumes.delete(user, resume_id):
        raise not_found("That resume")
    for kept in (store.versions, store.drafts, store.reviews):
        await kept.delete_of(user, resume_id)


@router.post("/{resume_id}/undo")
async def undo(resume_id: str, body: RevisionIn, user: User, store: StoreDep) -> ResumeOut:
    """Brings back the text from before the last AI fill or repair. Undo again to redo."""
    doc = await _load_at(store, user, resume_id, body.revision)
    if doc["previous_tex"] is None:
        raise not_found("An earlier version")
    changes = {"tex": doc["previous_tex"], "previous_tex": doc["tex"], "compile_status": "never"}
    return await _save(store, user, doc, "undo", changes)


@router.post("/{resume_id}/restore")
async def restore(resume_id: str, body: RestoreVersionIn, user: User, store: StoreDep) -> ResumeOut:
    """Brings back a version from the history. The text from before can be undone to."""
    doc = await _load_at(store, user, resume_id, body.revision)
    version = await store.versions.get(user, body.version_id)
    if not version or version["resume_id"] != doc["_id"]:
        raise not_found("That version")
    changes = {"tex": version["tex"], "previous_tex": doc["tex"], "compile_status": "never"}
    return await _save(store, user, doc, "restore", changes)


@router.put("/{resume_id}/sections", status_code=204)
async def save_sections(resume_id: str, body: SectionPlan, user: User, store: StoreDep) -> None:
    """Remembers the choice and order. The document changes only when it is filled."""
    if not await store.resumes.set_plan(user, resume_id, body.model_dump(mode="json")):
        raise not_found("That resume")


@router.post("/{resume_id}/sections/suggest")
async def suggest_sections(
    resume_id: str,
    body: LevelIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    profile: ProfileDep,
) -> Suggestion:
    """What AI would include, in which order, and why. Saves nothing."""
    limit(request, user, "ai", AI_PER_MINUTE)
    await _load(store, user, resume_id)
    texts = await store.sections.texts(user, profile["_id"])
    async with one_action(store, user):
        return await suggest(provider, profile["target_role"], body.level, texts)


@router.post("/{resume_id}/fill/check")
async def fill_check(
    resume_id: str, body: FillCheckIn, user: User, store: StoreDep, profile: ProfileDep
) -> FillCheckOut:
    await _load(store, user, resume_id)
    saved = await store.sections.all(user, profile["_id"])
    return FillCheckOut(questions=questions(saved, body.sections))


@router.post("/{resume_id}/fill")
async def fill(
    resume_id: str,
    body: FillIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    profile: ProfileDep,
) -> ResumeOut:
    limit(request, user, "ai", AI_PER_MINUTE)
    doc = await _load_at(store, user, resume_id, body.revision)
    chosen = list(dict.fromkeys(body.sections))
    content, flags = await build_content(store, provider, user, profile, chosen, body.answers)
    if not content.sections:
        raise AppError(422, "nothing_to_fill", "Those sections are empty. Add details first.")
    template = doc["template"]
    tex = render.render(template["preamble"], content, chosen)
    if len(tex) > MAX_TEX:
        raise AppError(422, "too_long", "That is too much for one resume. Choose fewer sections.")
    return await _save(
        store,
        user,
        doc,
        "fill",
        {
            "content": content.model_dump(mode="json"),
            "tex": tex,
            "previous_tex": doc["tex"],
            "compile_status": "never",
            "flags": [flag.model_dump(mode="json") for flag in flags],
        },
    )


@router.post("/{resume_id}/compile", response_class=Response)
async def compile_resume(
    resume_id: str,
    request: Request,
    user: User,
    store: StoreDep,
    compiler: CompilerDep,
    version: Literal["current", "last_working"] = "current",
) -> Response:
    """Returns the PDF, or the errors with their line numbers."""
    limit(request, user, "compile", COMPILES_PER_MINUTE)
    doc = await _load(store, user, resume_id)
    tex = doc["tex"] if version == "current" else doc["last_good_tex"]
    if tex is None:
        raise not_found("A working version")
    result = await compiler.compile(tex)
    if version == "current":
        await store.resumes.record_compile(user, resume_id, tex, doc["revision"], result.ok)
    if result.pdf is None:
        code = "compile_timeout" if result.timed_out else "latex_error"
        details = {
            "errors": result.errors,
            "has_working_version": doc["last_good_tex"] is not None,
        }
        raise AppError(422, code, "The document did not compile.", details=details)
    return Response(
        result.pdf,
        media_type="application/pdf",
        headers={
            "X-Page-Count": str(result.pages),
            "X-Resume-Revision": str(doc["revision"]),
            "Content-Disposition": 'inline; filename="resume.pdf"',
        },
    )


@router.post("/{resume_id}/repair")
async def repair(
    resume_id: str,
    body: RevisionIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    compiler: CompilerDep,
) -> RepairOut:
    """Up to 3 attempts. When none works, the text stays exactly as it was."""
    limit(request, user, "ai", AI_PER_MINUTE)
    doc = await _load_at(store, user, resume_id, body.revision)
    async with one_action(store, user):
        fixed, result, attempts = await repair_tex(provider, compiler, doc["tex"])
    if fixed is None:
        await store.resumes.record_compile(user, resume_id, doc["tex"], doc["revision"], False)
        doc["compile_status"] = "failed"
        return RepairOut(
            resume=resume_out(doc), fixed=False, attempts=attempts, errors=result.errors
        )
    changes: Doc = {"tex": fixed, "last_good_tex": fixed, "compile_status": "ok"}
    if fixed != doc["tex"]:
        changes["previous_tex"] = doc["tex"]
    resume = await _save(store, user, doc, "repair", changes)
    return RepairOut(resume=resume, fixed=True, attempts=attempts, errors=[])


@router.post("/{resume_id}/ask")
async def ask(
    resume_id: str,
    body: AskIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    compiler: CompilerDep,
    profile: ProfileDep,
) -> AskOut:
    """An answer and, if wanted, a proposed change. Nothing is saved here."""
    limit(request, user, "ai", AI_PER_MINUTE)
    doc = await _load_at(store, user, resume_id, body.revision)
    known = "\n".join((await store.sections.texts(user, profile["_id"])).values())
    earlier = [("Person" if turn.who == "you" else "You", turn.text) for turn in body.earlier]
    async with one_action(store, user):
        found = await ask_ai(provider, compiler, doc["tex"], body.message, earlier, known)
    return AskOut(
        reply=found.reply,
        tex=found.tex,
        changes=[ChangeOut(old=c.old, new=c.new) for c in found.changes],
        flags=found.flags,
        pages=found.pages,
    )


@router.get("/{resume_id}/review")
async def last_review(resume_id: str, user: User, store: StoreDep) -> LastReview:
    await _load(store, user, resume_id)
    doc = await store.reviews.get(user, resume_id)
    return LastReview(review=review_out(doc) if doc else None)


@router.post("/{resume_id}/review")
async def review(
    resume_id: str,
    body: ReviewIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    compiler: CompilerDep,
    profile: ProfileDep,
) -> ReviewOut:
    """Three separate AI reviews and one of them together. Judges the finished PDF."""
    limit(request, user, "ai", AI_PER_MINUTE)
    limit(request, user, "review", REVIEWS_PER_MINUTE)
    doc = await _load_at(store, user, resume_id, body.revision)
    made = await compiler.compile(doc["tex"])
    if made.pdf is None:
        raise AppError(422, "latex_error", "Fix the error in your resume first, then try again.")
    pages = await pdf_pages(made.pdf)
    async with one_action(store, user):
        result = await review_resume(
            provider, pages, doc["tex"], profile["full_name"], body.role, body.level, body.job
        )
    saved = await store.reviews.put(
        user,
        resume_id,
        {
            "role": body.role,
            "level": body.level,
            "job": body.job,
            "result": result.model_dump(mode="json"),
            "resume_revision": doc["revision"],
        },
    )
    return review_out(saved)
