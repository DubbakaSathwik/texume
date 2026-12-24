from typing import Any

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.auth import CurrentUser
from app.models.content import Kind
from app.repositories.base import Doc, OwnedRepository, now

HISTORY = 10


class Sections(OwnedRepository):
    collection_name = "sections"

    async def all(self, user: CurrentUser, profile_id: ObjectId) -> dict[Kind, Doc]:
        cursor = self._collection.find(self._mine(user, profile_id=profile_id))
        return {Kind(doc["kind"]): doc async for doc in cursor}

    async def texts(self, user: CurrentUser, profile_id: ObjectId) -> dict[Kind, str]:
        """The sections that have something in them, in the usual order."""
        saved = await self.all(user, profile_id)
        texts = {k: doc["active"]["text"] for k, doc in saved.items() if doc["active"]}
        return {kind: texts[kind] for kind in Kind if texts.get(kind, "").strip()}

    async def get(self, user: CurrentUser, profile_id: ObjectId, kind: Kind) -> Doc | None:
        return await self._collection.find_one(
            self._mine(user, profile_id=profile_id, kind=kind.value)
        )

    async def _change(
        self, user: CurrentUser, profile_id: ObjectId, kind: Kind, revision: int, change: Doc
    ) -> Doc | None:
        """Applies a change only if nobody saved in between. None means somebody did."""
        stamp = now()
        where = self._mine(user, profile_id=profile_id, kind=kind.value, revision=revision)
        change = {**change, "$inc": {"revision": 1, **change.get("$inc", {})}}
        change["$set"] = {**change.get("$set", {}), "updated_at": stamp}
        if revision == 0:
            blank: Doc = {"active": None, "pending": None, "history": [], "last_version": 0}
            touched = {name for part in change.values() for name in part}
            change["$setOnInsert"] = {
                "created_at": stamp,
                **{name: value for name, value in blank.items() if name not in touched},
            }
        try:
            return await self._collection.find_one_and_update(
                where, change, upsert=revision == 0, return_document=ReturnDocument.AFTER
            )
        except DuplicateKeyError:
            return None

    async def edit(
        self,
        user: CurrentUser,
        profile_id: ObjectId,
        kind: Kind,
        text: str,
        revision: int,
        version: int,
        source: str = "manual",
    ) -> Doc | None:
        active = {"text": text, "source": source, "version": version, "saved_at": now()}
        change = {"$set": {"active": active, "last_version": version}}
        return await self._change(user, profile_id, kind, revision, change)

    async def set_pending(
        self,
        user: CurrentUser,
        profile_id: ObjectId,
        kind: Kind,
        text: str,
        flags: list[dict[str, Any]],
    ) -> Doc:
        """Stores a sorted result beside the active text. The active text is not touched."""
        pending = {"text": text, "flags": flags, "created_at": now()}
        for _ in range(5):
            current = await self.get(user, profile_id, kind)
            revision = current["revision"] if current else 0
            saved = await self._change(
                user, profile_id, kind, revision, {"$set": {"pending": pending}}
            )
            if saved:
                return saved
        raise RuntimeError("section kept changing")

    async def drop_pending(
        self, user: CurrentUser, profile_id: ObjectId, kind: Kind, revision: int
    ) -> Doc | None:
        return await self._change(user, profile_id, kind, revision, {"$set": {"pending": None}})

    async def replace_active(
        self,
        user: CurrentUser,
        current: Doc,
        text: str,
        source: str,
        *,
        clear_pending: bool,
    ) -> Doc | None:
        """Makes `text` active and moves the old text to history, in one step."""
        version = current["last_version"] + 1
        active = {"text": text, "source": source, "version": version, "saved_at": now()}
        change: Doc = {"$set": {"active": active, "last_version": version}}
        if clear_pending:
            change["$set"]["pending"] = None
        if current["active"]:
            change["$push"] = {"history": {"$each": [current["active"]], "$slice": -HISTORY}}
        return await self._change(
            user, current["profile_id"], Kind(current["kind"]), current["revision"], change
        )
