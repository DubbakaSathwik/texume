"""Talks to the LaTeX compiler, a separate program next to the API."""

import time
from dataclasses import dataclass, field

import httpx

from app.core.config import Settings
from app.core.errors import AppError


@dataclass
class CompileResult:
    pdf: bytes | None = None
    pages: int = 0
    timed_out: bool = False
    errors: list[dict[str, str | int | None]] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.pdf is not None


class Compiler:
    def __init__(self, settings: Settings) -> None:
        secret = settings.compiler_shared_secret.get_secret_value()
        self._client = httpx.AsyncClient(
            base_url=settings.compiler_url,
            headers={"X-Compiler-Secret": secret},
            timeout=httpx.Timeout(180, connect=10),
        )
        self._last_wake = 0.0
        self.state = "starting"  # or "ready", or "wrong_secret"

    async def close(self) -> None:
        await self._client.aclose()

    async def wake(self) -> None:
        """Nudges a sleeping free service, at most every 20 seconds."""
        if time.monotonic() - self._last_wake < 20 and self._last_wake:
            return
        self._last_wake = time.monotonic()
        try:
            caller = (await self._client.get("/health", timeout=90)).json()["caller"]
            self.state = "ready" if caller == "known" else "wrong_secret"
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            self.state = "starting"

    async def compile(self, tex: str) -> CompileResult:
        starting = AppError(
            503,
            "compiler_starting",
            "The PDF maker is starting. This can take a minute.",
            retry_after=10,
        )
        try:
            response = await self._client.post("/compile", json={"tex": tex})
        except httpx.HTTPError as error:
            raise starting from error
        if response.status_code == 200 and response.content.startswith(b"%PDF"):
            pages = int(response.headers.get("x-page-count", "1"))
            return CompileResult(pdf=response.content, pages=pages)
        try:
            error_body = response.json()["error"]
            code = error_body["code"]
        except (ValueError, KeyError, TypeError):
            raise starting from None  # Render's own page while a service wakes up
        if code in ("latex_error", "timeout"):
            return CompileResult(timed_out=code == "timeout", errors=error_body.get("errors", []))
        if code == "busy":
            message = "The PDF maker is busy. Try again in a few seconds."
            raise AppError(503, "compiler_busy", message, retry_after=5)
        raise AppError(502, "compiler_error", "The PDF maker could not handle this document.")
