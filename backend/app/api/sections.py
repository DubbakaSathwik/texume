from fastapi import APIRouter, Request, Response

from app.api.deps import AI_PER_MINUTE, ProfileDep, ProviderDep, StoreDep
from app.api.schemas import (
    ApproveIn,
    DraftOut,
    LevelIn,
    RestoreIn,
    RevisionIn,
    SectionEditIn,
    SectionOut,
    SortIn,
    SortOut,
    section_out,
)
from app.core.auth import CurrentUser, User, limit
from app.core.errors import AppError, conflict, not_found
from app.models.content import TITLES, Kind
from app.repositories import Store
from app.repositories.base import Doc
from app.services.advising import draft_objective
from app.services.ai import one_action
from app.services.sorting import sort_history

router = APIRouter(prefix="/sections")


async def _current(store: Store, user: CurrentUser, profile: Doc, kind: Kind, revision: int) -> Doc:
    doc = await store.sections.get(user, profile["_id"], kind)
    if not doc:
        raise not_found("That section")
    if doc["revision"] != revision:
        raise conflict()
    return doc


@router.get("")
async def list_sections(user: User, store: StoreDep, profile: ProfileDep) -> list[SectionOut]:
    saved = await store.sections.all(user, profile["_id"])
    return [section_out(kind, saved.get(kind)) for kind in Kind]


@router.post("/sort")
async def sort(
    body: SortIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    profile: ProfileDep,
) -> SortOut:
    """Sorts pasted text. Results wait as "pending"; nothing in use changes."""
    limit(request, user, "ai", AI_PER_MINUTE)
    saved, lost = await sort_history(store, provider, user, profile["_id"], body.text)
    return SortOut(updated=[section_out(k, saved[k]) for k in Kind if k in saved], not_placed=lost)


@router.post("/objective/draft")
async def draft(
    body: LevelIn,
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    profile: ProfileDep,
) -> DraftOut:
    """An objective written from the other sections. Saves nothing."""
    limit(request, user, "ai", AI_PER_MINUTE)
    texts = await store.sections.texts(user, profile["_id"])
    texts.pop(Kind.objective, None)
    if not texts:
        raise AppError(422, "nothing_to_use", "Add your details first, so AI has facts to use.")
    async with one_action(store, user):
        text, flags = await draft_objective(provider, profile["target_role"], body.level, texts)
    return DraftOut(text=text, flags=flags)


@router.put("/{kind}")
async def edit(
    kind: Kind, body: SectionEditIn, user: User, store: StoreDep, profile: ProfileDep
) -> SectionOut:
    doc = await store.sections.get(user, profile["_id"], kind)
    if (doc["revision"] if doc else 0) != body.revision:
        raise conflict()
    # Typing changes the version in use; it does not make a new one for every autosave.
    version = doc["active"]["version"] if doc and doc["active"] else 0
    version = version or (doc["last_version"] if doc else 0) + 1
    version = max(version, doc["last_version"] if doc else 0)
    saved = await store.sections.edit(user, profile["_id"], kind, body.text, body.revision, version)
    if not saved:
        raise conflict()
    return section_out(kind, saved)


@router.post("/{kind}/approve")
async def approve(
    kind: Kind, body: ApproveIn, user: User, store: StoreDep, profile: ProfileDep
) -> SectionOut:
    """Makes the updated version the one in use. The old one moves to history."""
    doc = await _current(store, user, profile, kind, body.revision)
    if not doc["pending"]:
        raise not_found("An updated version")
    text = body.text if body.text is not None else doc["pending"]["text"]
    source = "ai" if text == doc["pending"]["text"] else "manual"
    saved = await store.sections.replace_active(user, doc, text, source, clear_pending=True)
    if not saved:
        raise conflict()
    return section_out(kind, saved)


@router.post("/{kind}/discard")
async def discard(
    kind: Kind, body: RevisionIn, user: User, store: StoreDep, profile: ProfileDep
) -> SectionOut:
    await _current(store, user, profile, kind, body.revision)
    saved = await store.sections.drop_pending(user, profile["_id"], kind, body.revision)
    if not saved:
        raise conflict()
    return section_out(kind, saved)


@router.post("/{kind}/restore")
async def restore(
    kind: Kind, body: RestoreIn, user: User, store: StoreDep, profile: ProfileDep
) -> SectionOut:
    """Goes back to an earlier version."""
    doc = await _current(store, user, profile, kind, body.revision)
    old = next((v for v in doc["history"] if v["version"] == body.version), None)
    if not old:
        raise not_found("That version")
    saved = await store.sections.replace_active(
        user, doc, old["text"], old["source"], clear_pending=False
    )
    if not saved:
        raise conflict()
    return section_out(kind, saved)


@router.get("/{kind}/file")
async def file(kind: Kind, user: User, store: StoreDep, profile: ProfileDep) -> Response:
    doc = await store.sections.get(user, profile["_id"], kind)
    if not doc or not doc["active"]:
        raise not_found("That section file")
    name = section_out(kind, None).file_name
    return Response(
        f"# {TITLES[kind]}\n\n{doc['active']['text'].strip()}\n",
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
