from datetime import timedelta

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.core.auth import CurrentUser
from app.repositories.base import Doc, now


class Usage:
    """Counts AI actions per user and UTC day."""

    def __init__(self, db: AsyncDatabase[Doc], limit: int) -> None:
        self._collection = db["ai_usage"]
        self.limit = limit

    @staticmethod
    def _today() -> str:
        return now().date().isoformat()

    async def left(self, user: CurrentUser) -> int:
        doc = await self._collection.find_one({"_id": f"{user.uid}:{self._today()}"})
        return max(0, self.limit - (doc["count"] if doc else 0))

    async def take(self, user: CurrentUser) -> str | None:
        """Uses one action. Returns the day it was counted on, or None at the limit."""
        if self.limit <= 0:
            return None
        day = self._today()
        first = {"owner_uid": user.uid, "day": day, "expires_at": now() + timedelta(days=3)}
        for _ in range(2):
            try:
                await self._collection.find_one_and_update(
                    {"_id": f"{user.uid}:{day}", "count": {"$lt": self.limit}},
                    {"$inc": {"count": 1}, "$setOnInsert": first},
                    upsert=True,
                    return_document=ReturnDocument.AFTER,
                )
                return day
            except DuplicateKeyError:
                # Either the limit is reached or another request made the row first.
                if await self.left(user) == 0:
                    return None
        return None

    async def give_back(self, user: CurrentUser, day: str) -> None:
        await self._collection.update_one(
            {"_id": f"{user.uid}:{day}", "count": {"$gt": 0}}, {"$inc": {"count": -1}}
        )
