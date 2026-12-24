"""Allows the new sections, and keeps each resume's own choice and order of sections."""

from copy import deepcopy
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

from migrations import m0001_validators_and_indexes as first

KINDS = [
    "objective",
    "projects",
    "experience",
    "education",
    "tech_stack",
    "achievements",
    "certificates",
    "activities",
    "languages",
    "interests",
    "hobbies",
]
LIST = {"bsonType": "array", "maxItems": 20, "items": {"enum": KINDS}}
PLAN = {
    "bsonType": "object",
    "additionalProperties": False,
    "required": ["level", "order", "chosen"],
    "properties": {
        "level": {"enum": ["student", "experienced", None]},
        "order": LIST,
        "chosen": LIST,
    },
}


def _validators() -> dict[str, dict[str, Any]]:
    changed = deepcopy({name: first.VALIDATORS[name] for name in ("sections", "templates")})
    changed["sections"]["$jsonSchema"]["properties"]["kind"] = {"enum": KINDS}
    changed["templates"]["$jsonSchema"]["properties"]["section_order"] = LIST
    changed["resumes"] = deepcopy(first.VALIDATORS["resumes"])
    fields = changed["resumes"]["$jsonSchema"]["properties"]
    fields["template"]["properties"]["section_order"] = LIST
    fields["plan"] = PLAN  # not required: older resumes have none
    return changed


VALIDATORS = _validators()


async def up(db: AsyncDatabase[dict[str, Any]]) -> None:
    for name, validator in VALIDATORS.items():
        await db.command(
            "collMod",
            name,
            validator=validator,
            validationLevel="strict",
            validationAction="error",
        )
