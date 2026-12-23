"""Serves the finished website from the same address as the API."""

import os
from collections.abc import MutableMapping
from typing import Any

from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.responses import RedirectResponse, Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class Site(StaticFiles):
    def __init__(self, folder: str) -> None:
        super().__init__(directory=folder, html=True)

    async def get_response(self, path: str, scope: MutableMapping[str, Any]) -> Response:
        if scope["path"].startswith("/api/"):
            raise HTTPException(404)  # unknown API addresses keep their JSON answer
        response = await super().get_response(path, scope)
        if isinstance(response, RedirectResponse):
            # /editor becomes /editor/. Without the host, because Render hides the "https" from us.
            query = scope["query_string"].decode("latin-1")
            response.headers["location"] = f"/{path}/" + (f"?{query}" if query else "")
        return response

    def file_response(
        self,
        full_path: str | os.PathLike[str],
        stat_result: os.stat_result,
        scope: Scope,
        status_code: int = 200,
    ) -> Response:
        """Sends the copy that was compressed at build time, which costs no work now."""
        small = f"{os.fspath(full_path)}.gz"
        if not os.path.exists(small):
            return super().file_response(full_path, stat_result, scope, status_code)
        if "gzip" not in Headers(scope=scope).get("accept-encoding", ""):
            response = super().file_response(full_path, stat_result, scope, status_code)
        else:
            response = super().file_response(small, os.stat(small), scope, status_code)
            response.headers["content-encoding"] = "gzip"
        response.headers["vary"] = "Accept-Encoding"
        return response


def is_site(path: str) -> bool:
    return path != "/health" and not path.startswith("/api/")


def site_headers(path: str) -> list[tuple[bytes, bytes]]:
    # The rules about scripts are inside each page (frontend/scripts/finish-build.mjs).
    keep = b"public, max-age=31536000, immutable" if path.startswith("/_next/static/") else None
    return [
        (b"cache-control", keep or b"no-cache"),
        (b"content-security-policy", b"frame-ancestors 'none'"),
        (b"x-frame-options", b"DENY"),
        (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
    ]
