from typing import Annotated

from fastapi import APIRouter, Query, Request, Response

from app.api.deps import AI_PER_MINUTE, COMPILES_PER_MINUTE, CompilerDep, ProviderDep, StoreDep
from app.api.schemas import TemplateDetail, TemplateEditIn, TemplateOut
from app.core.auth import CurrentUser, StrictUser, User, limit
from app.core.errors import AppError, conflict, not_found
from app.models.content import Kind
from app.repositories import Store
from app.repositories.base import Doc
from app.services import render
from app.services.ai import one_action
from app.services.importing import problem_with, rebuild
from app.services.picture import to_data_url

MAX_TEMPLATES = 20
router = APIRouter(prefix="/templates")


def _detail(doc: Doc) -> TemplateDetail:
    return TemplateDetail(id=str(doc["_id"]), built_in=False, **_fields(doc))


def _fields(doc: Doc) -> Doc:
    return {name: doc[name] for name in ("name", "preamble", "section_order", "revision")}


async def find(store: Store, user: CurrentUser, template_id: str) -> TemplateDetail:
    if built_in := render.BUILT_IN.get(template_id):
        return TemplateDetail(
            id=built_in.id,
            name=built_in.name,
            description=built_in.description,
            built_in=True,
            preamble=built_in.preamble,
        )
    doc = await store.templates.get(user, template_id)
    if not doc:
        raise not_found("That template")
    return _detail(doc)


@router.get("")
async def list_templates(user: User, store: StoreDep) -> list[TemplateOut]:
    built_in = [
        TemplateOut(id=t.id, name=t.name, description=t.description, built_in=True)
        for t in render.BUILT_IN.values()
    ]
    own = await store.templates.list(user)
    return built_in + [
        TemplateOut(id=str(d["_id"]), name=d["name"], built_in=False, revision=d["revision"])
        for d in own
    ]


@router.post("/import", status_code=201)
async def import_template(
    request: Request,
    user: User,
    store: StoreDep,
    provider: ProviderDep,
    compiler: CompilerDep,
    name: Annotated[str, Query(min_length=1, max_length=80)] = "Your template",
) -> TemplateDetail:
    """The request body is the file itself. It is never saved."""
    limit(request, user, "ai", AI_PER_MINUTE)
    if await store.templates.count(user) >= MAX_TEMPLATES:
        raise AppError(409, "too_many_templates", "Delete a template first. The limit is 20.")
    image = await to_data_url(await request.body())
    async with one_action(store, user):
        preamble, order = await rebuild(provider, compiler, image)
        doc = await store.templates.create(
            user,
            {
                "name": " ".join(name.split()) or "Your template",
                "preamble": preamble,
                "section_order": [kind.value for kind in order],
            },
        )
    return _detail(doc)


@router.get("/{template_id}")
async def get_template(template_id: str, user: User, store: StoreDep) -> TemplateDetail:
    return await find(store, user, template_id)


@router.get("/{template_id}/preview")
async def preview(
    template_id: str, request: Request, user: User, store: StoreDep, compiler: CompilerDep
) -> Response:
    """The template with sample details, to compare with the original picture."""
    limit(request, user, "compile", COMPILES_PER_MINUTE)
    template = await find(store, user, template_id)
    tex = render.render(template.preamble, render.SAMPLE, template.section_order)
    result = await compiler.compile(tex)
    if result.pdf is None:
        raise AppError(422, "latex_error", "This template does not compile.")
    return Response(result.pdf, media_type="application/pdf")


@router.patch("/{template_id}")
async def edit_template(
    template_id: str,
    body: TemplateEditIn,
    request: Request,
    user: User,
    store: StoreDep,
    compiler: CompilerDep,
) -> TemplateDetail:
    doc = await store.templates.get(user, template_id)
    if not doc:
        raise not_found("That template")
    if doc["revision"] != body.revision:
        raise conflict()
    changes = body.model_dump(exclude={"revision"}, exclude_none=True)
    if body.preamble is not None:
        limit(request, user, "compile", COMPILES_PER_MINUTE)
        order = [Kind(name) for name in doc["section_order"]]
        problem = await problem_with(compiler, body.preamble, order)
        if problem:
            raise AppError(
                422,
                "template_invalid",
                "This template cannot be used yet.",
                details={"why": problem},
            )
    saved = await store.templates.update(user, template_id, body.revision, changes)
    if not saved:
        raise conflict()
    return _detail(saved)


@router.delete("/{template_id}", status_code=204)
async def delete_template(template_id: str, user: StrictUser, store: StoreDep) -> None:
    """Resumes made from it keep working, because each one holds its own copy."""
    if not await store.templates.delete(user, template_id):
        raise not_found("That template")
