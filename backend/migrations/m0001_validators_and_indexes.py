"""Creates every collection with a strict validator and its indexes."""

from typing import Any

from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.asynchronous.database import AsyncDatabase

KINDS = [
    "projects",
    "experience",
    "education",
    "tech_stack",
    "certificates",
    "interests",
    "hobbies",
]


def text(limit: int) -> dict[str, Any]:
    return {"bsonType": "string", "maxLength": limit}


DATE = {"bsonType": "date"}
COUNT = {"bsonType": ["int", "long"], "minimum": 0}
UID = {"bsonType": "string", "minLength": 1, "maxLength": 128}
ID = {"bsonType": "objectId"}


def strict(fields: dict[str, Any], optional: tuple[str, ...] = ()) -> dict[str, Any]:
    fields = {"_id": {}, "created_at": DATE, "updated_at": DATE, **fields}
    required = [name for name in fields if name not in optional]
    schema = {
        "bsonType": "object",
        "additionalProperties": False,
        "required": required,
        "properties": fields,
    }
    return {"$jsonSchema": schema}


VERSION = {
    "bsonType": "object",
    "additionalProperties": False,
    "required": ["text", "source", "version", "saved_at"],
    "properties": {
        "text": text(20_000),
        "source": {"enum": ["manual", "ai", "answer"]},
        "version": COUNT,
        "saved_at": DATE,
    },
}
FLAGS = {"bsonType": "array", "maxItems": 500, "items": {"bsonType": "object"}}
PENDING = {
    "bsonType": ["object", "null"],
    "additionalProperties": False,
    "required": ["text", "flags", "created_at"],
    "properties": {"text": text(20_000), "flags": FLAGS, "created_at": DATE},
}

VALIDATORS: dict[str, dict[str, Any]] = {
    "users": strict({"_id": UID, "email": text(320), "password_hash": text(200)}),
    "sessions": {
        "$jsonSchema": {
            "bsonType": "object",
            "additionalProperties": False,
            "required": ["_id", "owner_uid", "created_at", "expires_at"],
            "properties": {
                "_id": {"bsonType": "string", "minLength": 64, "maxLength": 64},
                "owner_uid": UID,
                "created_at": DATE,
                "expires_at": DATE,
            },
        }
    },
    "profiles": strict(
        {
            "owner_uid": UID,
            "profile_name": text(80),
            "target_role": text(120),
            "full_name": text(120),
            "email": text(320),
            "portfolio_url": text(300),
            "github_url": text(300),
        }
    ),
    "sections": strict(
        {
            "owner_uid": UID,
            "profile_id": ID,
            "kind": {"enum": KINDS},
            "active": {**VERSION, "bsonType": ["object", "null"]},
            "pending": PENDING,
            "history": {"bsonType": "array", "maxItems": 10, "items": VERSION},
            "last_version": COUNT,
            "revision": COUNT,
        }
    ),
    "templates": strict(
        {
            "owner_uid": UID,
            "name": text(80),
            "preamble": text(60_000),
            "section_order": {"bsonType": "array", "items": {"enum": KINDS}},
            "revision": COUNT,
        }
    ),
    "resumes": strict(
        {
            "owner_uid": UID,
            "profile_id": ID,
            "template": {
                "bsonType": "object",
                "additionalProperties": False,
                "required": ["id", "name", "preamble", "section_order"],
                "properties": {
                    "id": text(40),
                    "name": text(80),
                    "preamble": text(60_000),
                    "section_order": {"bsonType": "array", "items": {"enum": KINDS}},
                },
            },
            "content": {"bsonType": "object"},
            "tex": text(100_000),
            "previous_tex": {"bsonType": ["string", "null"], "maxLength": 100_000},
            "last_good_tex": {"bsonType": ["string", "null"], "maxLength": 100_000},
            "compile_status": {"enum": ["never", "ok", "failed"]},
            "flags": FLAGS,
            "revision": COUNT,
        }
    ),
    "ai_usage": {
        "$jsonSchema": {
            "bsonType": "object",
            "additionalProperties": False,
            "required": ["_id", "owner_uid", "day", "count", "expires_at"],
            "properties": {
                "_id": text(160),
                "owner_uid": UID,
                "day": text(10),
                "count": COUNT,
                "expires_at": DATE,
            },
        }
    },
}

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="one_account_per_email", unique=True)],
    "sessions": [
        IndexModel([("owner_uid", ASCENDING)], name="own"),
        IndexModel([("expires_at", ASCENDING)], name="remove_expired", expireAfterSeconds=0),
    ],
    "profiles": [IndexModel([("owner_uid", ASCENDING)], name="one_profile_per_user", unique=True)],
    "sections": [
        IndexModel(
            [("owner_uid", ASCENDING), ("profile_id", ASCENDING), ("kind", ASCENDING)],
            name="one_section_per_kind",
            unique=True,
        )
    ],
    "templates": [IndexModel([("owner_uid", ASCENDING), ("_id", DESCENDING)], name="own_newest")],
    "resumes": [
        IndexModel(
            [("owner_uid", ASCENDING), ("updated_at", DESCENDING), ("_id", DESCENDING)],
            name="own_recent",
        )
    ],
    "ai_usage": [
        IndexModel([("expires_at", ASCENDING)], name="remove_old_days", expireAfterSeconds=0)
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
    for name, indexes in INDEXES.items():
        await db[name].create_indexes(indexes)
