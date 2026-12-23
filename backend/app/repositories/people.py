from datetime import timedelta
from typing import Any
from uuid import uuid4

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.core.auth import CurrentUser, token_id
from app.repositories.base import Doc, OwnedRepository, now

SESSION_LENGTH = timedelta(days=30)


class Users:
    """Accounts. Emails arrive in lower case; see SignInIn."""

    def __init__(self, db: AsyncDatabase[Doc]) -> None:
        self._collection = db["users"]

    async def create(self, email: str, password_hash: str) -> str | None:
        """The new user's ID, or None when the email is taken."""
        uid, stamp = uuid4().hex, now()
        try:
            await self._collection.insert_one(
                {
                    "_id": uid,
                    "email": email,
                    "password_hash": password_hash,
                    "created_at": stamp,
                    "updated_at": stamp,
                }
            )
        except DuplicateKeyError:
            return None
        return uid

    async def by_email(self, email: str) -> Doc | None:
        return await self._collection.find_one({"email": email})

    async def get(self, user: CurrentUser) -> Doc | None:
        return await self._collection.find_one({"_id": user.uid}, {"password_hash": 0})

    async def set_password(self, uid: str, password_hash: str) -> None:
        await self._collection.update_one(
            {"_id": uid}, {"$set": {"password_hash": password_hash, "updated_at": now()}}
        )


class Sessions:
    """Who is signed in where. Only a fingerprint of each token is kept."""

    def __init__(self, db: AsyncDatabase[Doc]) -> None:
        self._collection = db["sessions"]

    async def open(self, uid: str, token: str) -> None:
        stamp = now()
        await self._collection.insert_one(
            {
                "_id": token_id(token),
                "owner_uid": uid,
                "created_at": stamp,
                "expires_at": stamp + SESSION_LENGTH,
            }
        )

    async def owner(self, token: str) -> str | None:
        # MongoDB removes old sessions only once a minute, so the date is checked here too.
        found = await self._collection.find_one(
            {"_id": token_id(token), "expires_at": {"$gt": now()}}, {"owner_uid": 1}
        )
        return str(found["owner_uid"]) if found else None

    async def close(self, token: str) -> None:
        await self._collection.delete_one({"_id": token_id(token)})

    async def close_all(self, uid: str) -> None:
        await self._collection.delete_many({"owner_uid": uid})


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
