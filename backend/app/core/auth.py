"""The only place where Firebase tokens are checked."""

import json
import logging
from dataclasses import dataclass
from typing import Annotated, Any

import firebase_admin
from anyio import to_thread
from fastapi import Depends, Request
from firebase_admin import auth, credentials

from app.core.config import Settings
from app.core.errors import AppError

log = logging.getLogger("texume.auth")
USER_LIMIT = 120  # requests per minute


@dataclass(frozen=True)
class CurrentUser:
    uid: str
    email: str
    name: str


def start_firebase(settings: Settings) -> Any:
    options = {"projectId": settings.firebase_project_id, "httpTimeout": 10}
    raw = settings.firebase_service_account_json.get_secret_value()
    credential = credentials.Certificate(json.loads(raw)) if raw else None
    # A unique name lets tests create several apps in one process.
    return firebase_admin.initialize_app(credential, options, name=f"texume-{id(settings)}")


async def _verify(request: Request, check_revoked: bool) -> CurrentUser:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    refused = AppError(401, "sign_in_required", "Please sign in again.")
    if scheme.lower() != "bearer" or not token.strip():
        raise refused
    firebase = request.app.state.firebase

    def check() -> dict[str, Any]:
        claims: dict[str, Any] = auth.verify_id_token(token.strip(), firebase, check_revoked)
        return claims

    try:
        claims = await to_thread.run_sync(check)
    except auth.CertificateFetchError as error:
        raise AppError(503, "sign_in_unavailable", "Sign-in is unavailable. Try again.") from error
    except (ValueError, firebase_admin.exceptions.FirebaseError) as error:
        log.warning("token refused reason=%s", type(error).__name__)
        raise refused from error
    user = CurrentUser(
        uid=claims["uid"], email=str(claims.get("email", "")), name=str(claims.get("name", ""))
    )
    if not request.app.state.limiter.allow(f"user:{user.uid}", USER_LIMIT):
        raise too_many()
    return user


def too_many() -> AppError:
    message = "That was a lot of requests. Wait a minute and try again."
    return AppError(429, "too_many_requests", message, retry_after=60)


async def current_user(request: Request) -> CurrentUser:
    return await _verify(request, check_revoked=False)


async def current_user_strict(request: Request) -> CurrentUser:
    """For deleting things: also refuses tokens revoked before they expire."""
    return await _verify(request, check_revoked=True)


User = Annotated[CurrentUser, Depends(current_user)]
StrictUser = Annotated[CurrentUser, Depends(current_user_strict)]


def limit(request: Request, user: CurrentUser, name: str, per_minute: int) -> None:
    if not request.app.state.limiter.allow(f"{name}:{user.uid}", per_minute):
        raise too_many()
