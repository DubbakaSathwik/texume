from typing import Any

from pymongo import DESCENDING, ReturnDocument

from app.core.auth import CurrentUser
from app.repositories.base import Doc, OwnedRepository, now, object_id


class _Editable(OwnedRepository):
    async def get(self, user: CurrentUser, item_id: str) -> Doc | None:
        return await self._get(user, item_id)

    async def create(self, user: CurrentUser, fields: dict[str, Any]) -> Doc:
        stamp = now()
        doc = self._mine(user, **fields, revision=1, created_at=stamp, updated_at=stamp)
        await self._collection.insert_one(doc)
        return doc

    async def update(
        self, user: CurrentUser, item_id: str, revision: int, fields: dict[str, Any]
    ) -> Doc | None:
        """None when it is missing, not yours, or changed since `revision`."""
        return await self._collection.find_one_and_update(
            self._mine(user, _id=object_id(item_id), revision=revision),
            {"$set": {**fields, "updated_at": now()}, "$inc": {"revision": 1}},
            return_document=ReturnDocument.AFTER,
        )

    async def delete(self, user: CurrentUser, item_id: str) -> bool:
        return await self._delete(user, item_id)

    async def count(self, user: CurrentUser) -> int:
        return await self._count(user)


class Templates(_Editable):
    collection_name = "templates"

    async def list(self, user: CurrentUser) -> list[Doc]:
        cursor = self._collection.find(self._mine(user), {"preamble": 0})
        return await cursor.sort("_id", DESCENDING).to_list(100)


class Resumes(_Editable):
    collection_name = "resumes"

    async def page(self, user: CurrentUser, skip: int, limit: int) -> list[Doc]:
        fields = {"template.id": 1, "template.name": 1, "compile_status": 1}
        cursor = self._collection.find(
            self._mine(user), {**fields, "created_at": 1, "updated_at": 1}
        )
        order = [("updated_at", DESCENDING), ("_id", DESCENDING)]
        return await cursor.sort(order).skip(skip).limit(limit).to_list(limit)

    async def set_plan(self, user: CurrentUser, item_id: str, plan: Doc) -> bool:
        """Not a change of the text, so the revision stays. The last choice wins."""
        done = await self._collection.update_one(
            self._mine(user, _id=object_id(item_id)), {"$set": {"plan": plan}}
        )
        return done.matched_count == 1

    async def record_compile(
        self, user: CurrentUser, item_id: str, tex: str, revision: int, ok: bool
    ) -> None:
        """Notes the result, unless the text changed while it was compiling."""
        fields: Doc = {"compile_status": "ok" if ok else "failed"}
        if ok:
            fields["last_good_tex"] = tex
        await self._collection.update_one(
            self._mine(user, _id=object_id(item_id), revision=revision), {"$set": fields}
        )
