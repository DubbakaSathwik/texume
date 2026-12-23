from fastapi import APIRouter, Request

from app.api.deps import StoreDep
from app.api.schemas import MeOut, ProfileIn, ProfileOut, SessionOut, SignInIn, SignUpIn
from app.core.auth import (
    User,
    bearer,
    hash_password,
    new_token,
    password_matches,
    too_many,
)
from app.core.errors import AppError
from app.repositories import Store

router = APIRouter()

WRONG_PASSWORDS = 10  # per email, in 15 minutes


def _brake(request: Request) -> None:
    """Checking a password is slow on purpose, so one address may not ask for many."""
    per_minute = max(1, request.app.state.settings.address_requests_per_minute // 10)
    if not request.app.state.limiter.allow(f"password:{request.state.address}", per_minute):
        raise too_many()


async def _open_session(store: Store, uid: str) -> SessionOut:
    token = new_token()
    await store.sessions.open(uid, token)
    return SessionOut(token=token, user_id=uid)


@router.post("/auth/sign-up", status_code=201)
async def sign_up(body: SignUpIn, request: Request, store: StoreDep) -> SessionOut:
    _brake(request)
    uid = await store.users.create(
        body.email, await hash_password(body.password.get_secret_value())
    )
    if uid is None:
        raise AppError(409, "email_taken", "This email already has an account. Sign in instead.")
    return await _open_session(store, uid)


@router.post("/auth/sign-in")
async def sign_in(body: SignInIn, request: Request, store: StoreDep) -> SessionOut:
    _brake(request)
    tries = request.app.state.password_tries
    if not tries.allow(body.email, WRONG_PASSWORDS):
        message = "Too many tries for this email. Wait 15 minutes and try again."
        raise AppError(429, "too_many_tries", message, retry_after=900)
    account = await store.users.by_email(body.email)
    stored = account["password_hash"] if account else None
    if not await password_matches(stored, body.password.get_secret_value()) or not account:
        raise AppError(401, "wrong_sign_in", "The email or password is not right.")
    tries.forget(body.email)
    return await _open_session(store, account["_id"])


@router.post("/auth/sign-out", status_code=204)
async def sign_out(request: Request, user: User, store: StoreDep) -> None:
    await store.sessions.close(bearer(request))


@router.get("/me")
async def me(user: User, store: StoreDep) -> MeOut:
    account = await store.users.get(user)
    if not account:
        raise AppError(401, "sign_in_required", "Please sign in again.")
    profile = await store.profiles.get(user)
    return MeOut(
        email=account["email"],
        profile=ProfileOut.model_validate(profile) if profile else None,
        ai_actions_left=await store.usage.left(user),
        ai_actions_per_day=store.usage.limit,
    )


@router.put("/profile")
async def save_profile(body: ProfileIn, user: User, store: StoreDep) -> ProfileOut:
    return ProfileOut.model_validate(await store.profiles.save(user, body.model_dump()))
