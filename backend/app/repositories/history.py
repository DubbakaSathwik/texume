"""Things kept for 30 days: earlier versions of resumes, unfinished work and ATS reviews.

MongoDB removes them by itself, through the index on `expires_at`.
"""

import logging
from datetime import timedelta
from typing import Any

from bson import ObjectId
from pymongo import DESCENDING, ReturnDocument
from pymongo.errors import PyMongoError

from app.core.auth import CurrentUser
from app.repositories.base import Doc, OwnedRepository, now, object_id

log = logging.getLogger("texume.history")

KEPT = timedelta(days=30)
STRETCH = timedelta(minutes=10)  # typing within this time is one version
MAX_PER_RESUME = 60
MAX_PER_USER = 400


class _Kept(OwnedRepository):
    async def _put(self, user: CurrentUser, key: Doc, fields: Doc) -> Doc:
        """One document for each key. The newest wins."""
        stamp = now()
        doc: Doc = await self._collection.find_one_and_update(  # type: ignore[assignment]
            self._mine(user, **key),
            {
                "$set": {**fields, "updated_at": stamp, "expires_at": stamp + KEPT},
                "$setOnInsert": {"created_at": stamp},
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return doc

    async def delete_of(self, user: CurrentUser, resume_id: str) -> None:
        await self._collection.delete_many(self._mine(user, resume_id=object_id(resume_id)))


class Versions(_Kept):
    collection_name = "versions"

    async def record(self, user: CurrentUser, resume_id: ObjectId, before: str, saved: Doc,
                     reason: str) -> None:  # fmt: skip
        """Notes the new text. The resume itself is saved already, so a failure is only logged."""
        if saved["tex"] == before:
            return
        try:
            await self._record(user, resume_id, before, saved["tex"], reason)
        except PyMongoError:
            log.exception("a version was not kept")

    async def _record(
        self, user: CurrentUser, resume_id: ObjectId, before: str, tex: str, reason: str
    ) -> None:
        mine = self._mine(user, resume_id=resume_id)
        last = await self._collection.find_one(mine, sort=[("_id", DESCENDING)])
        if last is None:
            await self._add(user, resume_id, before, "start")
        elif reason == last["reason"] == "edit" and last["created_at"] > now() - STRETCH:
            stamp = now()
            await self._collection.update_one(
                self._mine(user, _id=last["_id"]),
                {"$set": {"tex": tex, "updated_at": stamp, "expires_at": stamp + KEPT}},
            )
            return
        await self._add(user, resume_id, tex, reason)
        await self._trim(mine, MAX_PER_RESUME)
        await self._trim(self._mine(user), MAX_PER_USER)

    async def _add(self, user: CurrentUser, resume_id: ObjectId, tex: str, reason: str) -> None:
        stamp = now()
        await self._collection.insert_one(
            self._mine(
                user,
                resume_id=resume_id,
                tex=tex,
                reason=reason,
                created_at=stamp,
                updated_at=stamp,
                expires_at=stamp + KEPT,
            )
        )

    async def _trim(self, mine: Doc, most: int) -> None:
        cursor = self._collection.find(mine, {"_id": 1}).sort("_id", DESCENDING).skip(most)
        old = [doc["_id"] for doc in await cursor.to_list(100)]
        if old:
            await self._collection.delete_many({**mine, "_id": {"$in": old}})

    async def page(
        self, user: CurrentUser, resume_id: str | None, skip: int, limit: int
    ) -> list[Doc]:
        query = self._mine(user)
        if resume_id is not None:
            query["resume_id"] = object_id(resume_id)
        cursor = self._collection.find(query, {"tex": 0}).sort("_id", DESCENDING)
        return await cursor.skip(skip).limit(limit).to_list(limit)

    async def get(self, user: CurrentUser, version_id: str) -> Doc | None:
        return await self._get(user, version_id)


class Drafts(_Kept):
    collection_name = "drafts"

    async def get(self, user: CurrentUser, key: str) -> Doc | None:
        return await self._collection.find_one(self._mine(user, key=key))

    async def put(self, user: CurrentUser, key: str, resume_id: str | None, text: str) -> Doc:
        owner: Any = object_id(resume_id) if resume_id else None
        return await self._put(user, {"key": key}, {"resume_id": owner, "text": text})

    async def delete(self, user: CurrentUser, key: str) -> None:
        await self._collection.delete_one(self._mine(user, key=key))


class Reviews(_Kept):
    collection_name = "reviews"

    async def get(self, user: CurrentUser, resume_id: str) -> Doc | None:
        return await self._collection.find_one(self._mine(user, resume_id=object_id(resume_id)))

    async def put(self, user: CurrentUser, resume_id: str, fields: Doc) -> Doc:
        return await self._put(user, {"resume_id": object_id(resume_id)}, fields)
