"""Earlier versions of resumes, and unfinished work. Both are kept for 30 days."""

import re
from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response

from app.api.deps import COMPILES_PER_MINUTE, CompilerDep, StoreDep
from app.api.schemas import DraftIn, KeptDraft, VersionList, VersionSummary
from app.core.auth import CurrentUser, User, limit
from app.core.errors import AppError, not_found
from app.repositories import Store

router = APIRouter()
Key = Annotated[str, Path(pattern=r"^(?:profile|paste|(?:fill|review):[0-9a-f]{24})$")]


@router.get("/versions")
async def list_versions(
    user: User,
    store: StoreDep,
    resume: Annotated[str | None, Query(max_length=40)] = None,
    page: Annotated[int, Query(ge=1, le=50)] = 1,
) -> VersionList:
    size = 30
    docs = await store.versions.page(user, resume, (page - 1) * size, size + 1)
    names = {doc["_id"]: doc["template"]["name"] for doc in await store.resumes.page(user, 0, 50)}
    items = [
        VersionSummary(
            id=str(doc["_id"]),
            resume_id=str(doc["resume_id"]),
            template_name=names[doc["resume_id"]],
            reason=doc["reason"],
            saved_at=doc["updated_at"],
        )
        for doc in docs[:size]
        if doc["resume_id"] in names
    ]
    return VersionList(items=items, has_more=len(docs) > size)


@router.post("/versions/{version_id}/compile", response_class=Response)
async def compile_version(
    version_id: str, request: Request, user: User, store: StoreDep, compiler: CompilerDep
) -> Response:
    limit(request, user, "compile", COMPILES_PER_MINUTE)
    version = await store.versions.get(user, version_id)
    if not version:
        raise not_found("That version")
    result = await compiler.compile(version["tex"])
    if result.pdf is None:
        raise AppError(422, "latex_error", "This version has an error, so it has no preview.")
    headers = {"X-Page-Count": str(result.pages)}
    return Response(result.pdf, media_type="application/pdf", headers=headers)


async def _resume_of(store: Store, user: CurrentUser, key: str) -> str | None:
    found = re.search(r":(.+)$", key)
    if not found:
        return None
    if not await store.resumes.get(user, found[1]):
        raise not_found("That resume")
    return found[1]


@router.get("/drafts/{key}")
async def get_draft(key: Key, user: User, store: StoreDep) -> KeptDraft:
    draft = await store.drafts.get(user, key)
    return KeptDraft(text=draft["text"] if draft else "")


@router.put("/drafts/{key}", status_code=204)
async def save_draft(key: Key, body: DraftIn, user: User, store: StoreDep) -> None:
    """The newest text wins. An empty text removes the draft."""
    if body.text:
        await store.drafts.put(user, key, await _resume_of(store, user, key), body.text)
    else:
        await store.drafts.delete(user, key)
