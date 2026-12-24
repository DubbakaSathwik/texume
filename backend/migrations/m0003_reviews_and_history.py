"""Adds ATS reviews, earlier versions of resumes, and unfinished work. All are removed by age."""

from typing import Any

from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.asynchronous.database import AsyncDatabase

from migrations.m0001_validators_and_indexes import DATE, ID, UID, strict, text

LEVEL = {"enum": ["student", "experienced"]}

VALIDATORS: dict[str, dict[str, Any]] = {
    "reviews": strict(
        {
            "owner_uid": UID,
            "resume_id": ID,
            "role": text(120),
            "level": LEVEL,
            "job": text(6_000),
            "result": {"bsonType": "object"},
            "resume_revision": {"bsonType": ["int", "long"], "minimum": 0},
            "expires_at": DATE,
        }
    ),
    "versions": strict(
        {
            "owner_uid": UID,
            "resume_id": ID,
            "tex": text(100_000),
            "reason": {"enum": ["start", "edit", "change", "fill", "repair", "undo", "restore"]},
            "expires_at": DATE,
        }
    ),
    "drafts": strict(
        {
            "owner_uid": UID,
            "key": text(40),
            "resume_id": {"bsonType": ["objectId", "null"]},
            "text": text(45_000),
            "expires_at": DATE,
        }
    ),
}

OLD = IndexModel([("expires_at", ASCENDING)], name="remove_expired", expireAfterSeconds=0)
INDEXES = {
    "reviews": [
        OLD,
        IndexModel(
            [("owner_uid", ASCENDING), ("resume_id", ASCENDING)],
            name="one_review_per_resume",
            unique=True,
        ),
    ],
    "versions": [
        OLD,
        IndexModel(
            [("owner_uid", ASCENDING), ("resume_id", ASCENDING), ("_id", DESCENDING)],
            name="own_newest_of_resume",
        ),
        IndexModel([("owner_uid", ASCENDING), ("_id", DESCENDING)], name="own_newest"),
    ],
    "drafts": [
        OLD,
        IndexModel(
            [("owner_uid", ASCENDING), ("key", ASCENDING)], name="one_draft_per_key", unique=True
        ),
    ],
}


async def up(db: AsyncDatabase[dict[str, Any]]) -> None:
    existing = set(await db.list_collection_names())
    for name, validator in VALIDATORS.items():
        if name not in existing:
            await db.create_collection(name)
        await db.command(
            "collMod",
            name,
            validator=validator,
            validationLevel="strict",
            validationAction="error",
        )
        await db[name].create_indexes(INDEXES[name])
