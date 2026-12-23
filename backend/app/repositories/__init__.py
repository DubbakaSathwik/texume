from dataclasses import dataclass

from pymongo.asynchronous.database import AsyncDatabase

from app.repositories.base import Doc, connect, ping
from app.repositories.documents import Resumes, Templates
from app.repositories.people import Profiles, Sessions, Users
from app.repositories.sections import Sections
from app.repositories.usage import Usage


@dataclass
class Store:
    users: Users
    sessions: Sessions
    profiles: Profiles
    sections: Sections
    templates: Templates
    resumes: Resumes
    usage: Usage
    _db: AsyncDatabase[Doc]

    async def healthy(self) -> bool:
        return await ping(self._db)


def open_store(db: AsyncDatabase[Doc], ai_daily_limit: int) -> Store:
    return Store(
        users=Users(db),
        sessions=Sessions(db),
        profiles=Profiles(db),
        sections=Sections(db),
        templates=Templates(db),
        resumes=Resumes(db),
        usage=Usage(db, ai_daily_limit),
        _db=db,
    )


__all__ = ["Store", "connect", "open_store"]
