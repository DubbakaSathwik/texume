from typing import Annotated, cast

from fastapi import Depends, Request

from app.core.auth import User
from app.core.errors import AppError
from app.repositories import Store
from app.repositories.base import Doc
from app.services.ai import Provider
from app.services.compiler import Compiler

AI_PER_MINUTE = 6
COMPILES_PER_MINUTE = 20
REVIEWS_PER_MINUTE = 2


def _store(request: Request) -> Store:
    return cast(Store, request.app.state.store)


def _compiler(request: Request) -> Compiler:
    return cast(Compiler, request.app.state.compiler)


def _provider(request: Request) -> Provider:
    return cast(Provider, request.app.state.provider)


StoreDep = Annotated[Store, Depends(_store)]
CompilerDep = Annotated[Compiler, Depends(_compiler)]
ProviderDep = Annotated[Provider, Depends(_provider)]


async def _profile(store: StoreDep, user: User) -> Doc:
    profile = await store.profiles.get(user)
    if not profile:
        raise AppError(409, "profile_needed", "Create your profile first.")
    return profile


ProfileDep = Annotated[Doc, Depends(_profile)]
