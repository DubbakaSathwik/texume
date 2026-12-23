from fastapi import APIRouter

from app.api.deps import StoreDep
from app.api.schemas import MeOut, ProfileIn, ProfileOut
from app.core.auth import User

router = APIRouter()


@router.get("/me")
async def me(user: User, store: StoreDep) -> MeOut:
    await store.users.ensure(user)
    profile = await store.profiles.get(user)
    return MeOut(
        email=user.email,
        name=user.name,
        profile=ProfileOut.model_validate(profile) if profile else None,
        ai_actions_left=await store.usage.left(user),
        ai_actions_per_day=store.usage.limit,
    )


@router.put("/profile")
async def save_profile(body: ProfileIn, user: User, store: StoreDep) -> ProfileOut:
    return ProfileOut.model_validate(await store.profiles.save(user, body.model_dump()))
