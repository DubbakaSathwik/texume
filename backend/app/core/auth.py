"""Who is asking: password hashing, session tokens and the check on every private request."""

import hashlib
import secrets
from dataclasses import dataclass
from typing import Annotated

from anyio import CapacityLimiter, to_thread
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from fastapi import Depends, Request

from app.core.errors import AppError

USER_LIMIT = 120  # requests per minute

# OWASP's recommended minimum for Argon2id. Render's free server is small, so no more than that.
_hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1)
_one_at_a_time = CapacityLimiter(1)  # hashing uses memory and all of the free plan's CPU
# Checked when the email is unknown, so that the answer takes as long as for a known one.
_nobody = _hasher.hash(secrets.token_urlsafe())


@dataclass(frozen=True)
class CurrentUser:
    uid: str


async def hash_password(password: str) -> str:
    return await to_thread.run_sync(_hasher.hash, password, limiter=_one_at_a_time)


async def password_matches(stored: str | None, password: str) -> bool:
    def check() -> bool:
        try:
            return _hasher.verify(stored or _nobody, password) and stored is not None
        except (Argon2Error, InvalidHashError):
            return False

    return await to_thread.run_sync(check, limiter=_one_at_a_time)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_id(token: str) -> str:
    """What the database keeps. A copy of the database does not let anyone sign in."""
    return hashlib.sha256(token.encode()).hexdigest()


def bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def too_many() -> AppError:
    message = "That was a lot of requests. Wait a minute and try again."
    return AppError(429, "too_many_requests", message, retry_after=60)


async def current_user(request: Request) -> CurrentUser:
    token = bearer(request)
    uid = await request.app.state.store.sessions.owner(token) if token else None
    if not uid:
        raise AppError(401, "sign_in_required", "Please sign in again.")
    if not request.app.state.limiter.allow(f"user:{uid}", USER_LIMIT):
        raise too_many()
    return CurrentUser(uid)


User = Annotated[CurrentUser, Depends(current_user)]


def limit(request: Request, user: CurrentUser, name: str, per_minute: int) -> None:
    if not request.app.state.limiter.allow(f"{name}:{user.uid}", per_minute):
        raise too_many()
