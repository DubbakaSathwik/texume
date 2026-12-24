"""Texume API."""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from starlette.middleware.cors import CORSMiddleware

from app.api import account, history, resumes, sections, templates
from app.core import errors
from app.core.config import Settings
from app.core.middleware import RateLimiter, RequestMiddleware
from app.core.site import Site
from app.repositories import connect, open_store
from app.services.ai import Provider, Services
from app.services.compiler import Compiler
from migrations.run import migrate

log = logging.getLogger("texume")


def _request_id(request: Request) -> str:
    return str(getattr(request.state, "request_id", ""))


def _add_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(errors.AppError)
    async def known(request: Request, error: errors.AppError) -> JSONResponse:
        payload = errors.body(
            error.code,
            error.message,
            _request_id(request),
            fields=error.fields,
            details=error.details,
        )
        headers = {"Retry-After": str(error.retry_after)} if error.retry_after else None
        return JSONResponse(payload, error.status, headers)

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, error: RequestValidationError) -> JSONResponse:
        fields: dict[str, str] = {}
        for item in error.errors():
            name = ".".join(str(part) for part in item["loc"][1:]) or "body"
            fields[name] = item["msg"].removeprefix("Value error, ")
        message = "Please check the highlighted fields."
        payload = errors.body("invalid_request", message, _request_id(request), fields=fields)
        return JSONResponse(payload, 422)

    @app.exception_handler(HTTPException)
    async def http(request: Request, error: HTTPException) -> JSONResponse:
        code, message = {
            404: ("not_found", "That address does not exist."),
            413: ("too_large", "That is too large to send."),
        }.get(error.status_code, ("not_allowed", "That request is not allowed."))
        payload = errors.body(code, message, _request_id(request))
        return JSONResponse(payload, error.status_code)


def create_app(settings: Settings | None = None, provider: Provider | None = None) -> FastAPI:
    config = settings or Settings()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        client, db = connect(config.mongodb_uri.get_secret_value(), config.mongodb_db_name)
        if config.migrate_on_start:  # a failure stops the start, so Render keeps the old version
            log.info("migrations run=%s", await migrate(db))
        state = app.state
        state.store = open_store(db, config.ai_daily_limit)
        state.compiler = Compiler(config)
        state.provider = provider or Services(config)
        state.background = set()
        yield
        for task in state.background:
            task.cancel()
        await state.provider.close()
        await state.compiler.close()
        await client.close()

    docs: dict[str, Any] = {}
    if config.app_env == "production":
        docs = {"docs_url": None, "redoc_url": None, "openapi_url": None}
    app = FastAPI(title="Texume API", version="1", lifespan=lifespan, **docs)
    app.state.settings = config
    app.state.limiter = RateLimiter()
    app.state.password_tries = RateLimiter(window=15 * 60)
    _add_error_handlers(app)
    app.add_middleware(
        RequestMiddleware,
        limiter=app.state.limiter,
        per_minute=config.address_requests_per_minute,
        has_site=bool(config.site_folder),
    )
    # Added last, so it is outermost and error replies carry CORS headers too.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_allowed_origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["X-Page-Count", "X-Resume-Revision", "X-Request-ID", "Retry-After"],
        max_age=3600,
    )

    @app.get("/health")
    async def health(request: Request) -> JSONResponse:
        """Also checks that the compiler answers."""
        task = asyncio.create_task(request.app.state.compiler.wake())
        request.app.state.background.add(task)
        task.add_done_callback(request.app.state.background.discard)
        healthy = await request.app.state.store.healthy()
        reply = {
            "status": "ok" if healthy else "degraded",
            "compiler": request.app.state.compiler.state,
            "version": config.render_git_commit[:12],
        }
        return JSONResponse(reply, 200 if healthy else 503)

    api = APIRouter(prefix="/api/v1")
    for module in (account, sections, templates, resumes, history):
        api.include_router(module.router)
    app.include_router(api)
    if config.site_folder:  # last, because it answers every other address
        app.mount("/", Site(config.site_folder))
    return app
