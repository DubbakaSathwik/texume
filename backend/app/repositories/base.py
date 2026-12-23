"""Shared pieces of the data layer. Only this package may touch MongoDB collections.

Every function takes the verified user and adds `owner_uid` to the query itself, so a caller
cannot forget it. Another user's document looks exactly like one that does not exist.
"""

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from bson.codec_options import CodecOptions
from pymongo import AsyncMongoClient
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.database import AsyncDatabase

from app.core.auth import CurrentUser

Doc = dict[str, Any]


def now() -> datetime:
    stamp = datetime.now(UTC)
    return stamp.replace(microsecond=stamp.microsecond // 1000 * 1000)  # MongoDB's precision


def object_id(value: str) -> ObjectId | None:
    return ObjectId(value) if ObjectId.is_valid(value) else None


def connect(uri: str, name: str) -> tuple[AsyncMongoClient[Doc], AsyncDatabase[Doc]]:
    client: AsyncMongoClient[Doc] = AsyncMongoClient(
        uri, serverSelectionTimeoutMS=8_000, maxPoolSize=20, appname="texume"
    )
    options: CodecOptions[Doc] = CodecOptions(tz_aware=True)
    return client, client.get_database(name, codec_options=options)


async def ping(db: AsyncDatabase[Doc]) -> bool:
    try:
        await db.command("ping")
    except Exception:
        return False
    return True


class OwnedRepository:
    collection_name = ""

    def __init__(self, db: AsyncDatabase[Doc]) -> None:
        self._collection: AsyncCollection[Doc] = db[self.collection_name]

    @staticmethod
    def _mine(user: CurrentUser, **query: Any) -> Doc:
        return {**query, "owner_uid": user.uid}

    async def _get(self, user: CurrentUser, item_id: str) -> Doc | None:
        key = object_id(item_id)
        return await self._collection.find_one(self._mine(user, _id=key)) if key else None

    async def _delete(self, user: CurrentUser, item_id: str) -> bool:
        key = object_id(item_id)
        if not key:
            return False
        return (await self._collection.delete_one(self._mine(user, _id=key))).deleted_count == 1

    async def _count(self, user: CurrentUser) -> int:
        return await self._collection.count_documents(self._mine(user), limit=1000)
