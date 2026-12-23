"""Compiler service: LaTeX in, PDF or a clear error out."""

import asyncio
import hmac
import logging
import os
import time
from typing import Annotated, Any

from fastapi import FastAPI, Header, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.latex import compile_tex

MAX_TEX_CHARS = 100_000
MAX_BODY_BYTES = 1_000_000
MAX_WAITING = 5
MIN_SECRET_CHARS = 32

logging.basicConfig(level=logging.INFO, format="%(message)s")
log = logging.getLogger("compiler")


class CompileRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tex: str = Field(min_length=1, max_length=MAX_TEX_CHARS)


def failure(status: int, code: str, message: str, **extra: Any) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message, **extra}}, status_code=status)


def create_app(secret: str | None = None) -> FastAPI:
    shared_secret = secret or os.environ.get("COMPILER_SHARED_SECRET", "")
    if len(shared_secret) < MIN_SECRET_CHARS:
        raise RuntimeError("COMPILER_SHARED_SECRET is missing or too short")
    if os.geteuid() != 0:
        raise RuntimeError("Start as root, so LaTeX can run as a separate, weaker user")

    app = FastAPI(title="Texume compiler", docs_url=None, redoc_url=None, openapi_url=None)
    one_at_a_time = asyncio.Lock()
    app.state.waiting = 0

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return failure(422, "invalid_request", "Send LaTeX text of up to 100,000 characters.")

    @app.middleware("http")
    async def guard(request: Request, call_next: Any) -> Response:
        # Checked before the body is read, so strangers cannot make the service do work.
        if request.url.path != "/health":
            given = request.headers.get("x-compiler-secret", "").encode()
            if not hmac.compare_digest(given, shared_secret.encode()):
                return failure(401, "unauthorized", "Not allowed.")
            length = request.headers.get("content-length", "")
            if not length.isdigit():
                return failure(411, "length_required", "Content-Length is required.")
            if int(length) > MAX_BODY_BYTES:
                return failure(413, "too_large", "The document is too large.")
        response: Response = await call_next(request)
        return response

    @app.get("/health")
    async def health(x_compiler_secret: Annotated[str, Header()] = "") -> dict[str, str]:
        """Tells our backend whether both services have the same secret."""
        known = hmac.compare_digest(x_compiler_secret.encode(), shared_secret.encode())
        return {"status": "ok", "caller": "known" if known else "unknown"}

    @app.post("/compile")
    async def compile_document(
        body: CompileRequest, x_request_id: Annotated[str, Header(max_length=64)] = "-"
    ) -> Response:
        if app.state.waiting > MAX_WAITING:
            busy = failure(503, "busy", "The compiler is busy. Try again shortly.")
            busy.headers["Retry-After"] = "5"
            return busy
        app.state.waiting += 1
        try:
            async with one_at_a_time:
                started = time.monotonic()
                result = await compile_tex(body.tex)
                seconds = time.monotonic() - started
        finally:
            app.state.waiting -= 1
        # Never log the document itself. An ID with line breaks could fake log entries.
        request_id = x_request_id.replace("\r", "").replace("\n", "")
        ok = result.pdf is not None
        log.info("compile request=%s ok=%s seconds=%.2f", request_id, ok, seconds)
        if result.pdf is None:
            code = "timeout" if result.timed_out else "latex_error"
            errors = [{"message": e.message, "line": e.line} for e in result.errors]
            return failure(422, code, "The document did not compile.", errors=errors)
        headers = {"X-Page-Count": str(result.pages)}
        return Response(result.pdf, media_type="application/pdf", headers=headers)

    return app
