from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request, Response

from app.api.deps import (
    AI_PER_MINUTE,
    COMPILES_PER_MINUTE,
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
    LevelIn,
    RepairOut,
    ResumeEditIn,
    ResumeIn,
    ResumeList,
    ResumeOut,
    ResumeSummary,
    RevisionIn,
    SectionPlan,
    resume_out,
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
from app.services.repair import repair as repair_tex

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
    saved = await store.resumes.update(user, resume_id, body.revision, changes)
    if not saved:
        raise conflict()
    return resume_out(saved)


@router.delete("/{resume_id}", status_code=204)
async def delete_resume(resume_id: str, user: User, store: StoreDep) -> None:
    if not await store.resumes.delete(user, resume_id):
        raise not_found("That resume")


@router.post("/{resume_id}/undo")
async def undo(resume_id: str, body: RevisionIn, user: User, store: StoreDep) -> ResumeOut:
    """Brings back the text from before the last AI fill or repair. Undo again to redo."""
    doc = await _load_at(store, user, resume_id, body.revision)
    if doc["previous_tex"] is None:
        raise not_found("An earlier version")
    saved = await store.resumes.update(
        user,
        resume_id,
        body.revision,
        {"tex": doc["previous_tex"], "previous_tex": doc["tex"], "compile_status": "never"},
    )
    if not saved:
        raise conflict()
    return resume_out(saved)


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
    saved = await store.resumes.update(
        user,
        resume_id,
        body.revision,
        {
            "content": content.model_dump(mode="json"),
            "tex": tex,
            "previous_tex": doc["tex"],
            "compile_status": "never",
            "flags": [flag.model_dump(mode="json") for flag in flags],
        },
    )
    if not saved:
        raise conflict()
    return resume_out(saved)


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
    saved = await store.resumes.update(user, resume_id, body.revision, changes)
    if not saved:
        raise conflict()
    return RepairOut(resume=resume_out(saved), fixed=True, attempts=attempts, errors=[])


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
