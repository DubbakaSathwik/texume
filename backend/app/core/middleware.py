"""Request ID, body limit, per-address rate limit, security headers and safe 500 errors."""

import json
import logging
import time
import uuid
from collections import deque
from typing import Any

from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core import errors
from app.core.site import is_site, site_headers

log = logging.getLogger("texume")

MAX_BODY = 1_000_000
MAX_IMPORT_BODY = 8_000_000
IMPORT_PATH = "/api/v1/templates/import"
API_HEADERS = [
    (b"cache-control", b"no-store"),
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
]


class RateLimiter:
    """Sliding window, in memory. Enough while there is one backend instance."""

    def __init__(self, window: float = 60) -> None:
        self.window = window
        self._hits: dict[str, deque[float]] = {}

    def allow(self, key: str, limit: int) -> bool:
        now = time.monotonic()
        if len(self._hits) > 10_000:
            self._hits = {k: v for k, v in self._hits.items() if v and v[-1] > now - self.window}
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True

    def forget(self, key: str) -> None:
        self._hits.pop(key, None)


class _TooLarge(HTTPException):
    """FastAPI passes this kind of error on; others would become a vague 400."""

    def __init__(self) -> None:
        super().__init__(413)


class RequestMiddleware:
    def __init__(
        self, app: ASGIApp, limiter: RateLimiter, per_minute: int, has_site: bool = False
    ) -> None:
        self.app = app
        self.limiter = limiter
        self.per_minute = per_minute
        self.has_site = has_site

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path = scope["path"]
        show_site = self.has_site and is_site(path)
        request_id = uuid.uuid4().hex[:16]
        scope.setdefault("state", {})["request_id"] = request_id
        started = time.monotonic()
        status = 0

        async def reply(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                message["headers"] = [
                    *message.get("headers", []),
                    (b"x-request-id", request_id.encode()),
                    (b"x-content-type-options", b"nosniff"),
                    (b"referrer-policy", b"no-referrer"),
                    (b"strict-transport-security", b"max-age=31536000"),
                    *(site_headers(path) if show_site else API_HEADERS),
                ]
            await send(message)

        async def fail(code_status: int, code: str, text: str) -> None:
            payload = json.dumps(errors.body(code, text, request_id)).encode()
            headers: list[Any] = [(b"content-type", b"application/json")]
            headers.append((b"content-length", str(len(payload)).encode()))
            start = {"type": "http.response.start", "status": code_status, "headers": headers}
            await reply(start)
            await send({"type": "http.response.body", "body": payload})

        headers = dict(scope["headers"])
        # Render adds the visitor's address here. It can be forged, so this is only a coarse
        # brake; the limits that matter are per signed-in user and per email.
        forwarded = headers.get(b"x-forwarded-for", b"").decode("latin-1").split(",")[0].strip()
        address = forwarded or (scope["client"][0] if scope.get("client") else "unknown")
        scope["state"]["address"] = address[:64]
        limit = MAX_IMPORT_BODY if scope["path"] == IMPORT_PATH else MAX_BODY
        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise _TooLarge
            return message

        length = headers.get(b"content-length", b"0")
        try:
            # The site's own files are cheap, and one page needs many of them.
            if not show_site and not self.limiter.allow(f"ip:{address[:64]}", self.per_minute):
                await fail(429, "too_many_requests", "Too many requests. Wait a minute.")
            elif not length.isdigit() or int(length) > limit:
                await fail(413, "too_large", "That is too large to send.")
            else:
                await self.app(scope, limited_receive, reply)
        except _TooLarge:
            if not status:
                await fail(413, "too_large", "That is too large to send.")
        except Exception as error:
            # The type only: messages can contain user text.
            log.error("unhandled request=%s error=%s", request_id, type(error).__name__)
            if status:
                raise
            await fail(500, "server_error", "Something went wrong on our side. Try again.")
        finally:
            log.info(
                "request=%s method=%s route=%s status=%s ms=%d",
                request_id,
                scope["method"],
                getattr(scope.get("route"), "path", "-"),
                status,
                (time.monotonic() - started) * 1000,
            )
