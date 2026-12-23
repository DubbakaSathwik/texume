from typing import Any

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from app.core.auth import CurrentUser
from app.repositories.base import Doc, OwnedRepository, now


class Users:
    def __init__(self, db: AsyncDatabase[Doc]) -> None:
        self._collection = db["users"]

    async def ensure(self, user: CurrentUser) -> None:
        stamp = now()
        await self._collection.update_one(
            {"_id": user.uid},
            {
                "$set": {
                    "email": user.email[:320],
                    "name": user.name[:300],
                    "updated_at": stamp,
                },
                "$setOnInsert": {"created_at": stamp},
            },
            upsert=True,
        )


class Profiles(OwnedRepository):
    collection_name = "profiles"

    async def get(self, user: CurrentUser) -> Doc | None:
        return await self._collection.find_one(self._mine(user))

    async def save(self, user: CurrentUser, fields: dict[str, Any]) -> Doc:
        stamp = now()
        saved = await self._collection.find_one_and_update(
            self._mine(user),
            {"$set": {**fields, "updated_at": stamp}, "$setOnInsert": {"created_at": stamp}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        assert saved is not None  # noqa: S101 - an upsert always returns the document
        return saved
