"""Runs pending database migrations in order.

uv run python -m migrations.run --dry-run
uv run python -m migrations.run
"""

import argparse
import asyncio
import importlib
import pkgutil
import re
from datetime import UTC, datetime
from typing import Any

from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

import migrations
from app.core.config import Settings


def names() -> list[str]:
    found = [m.name for m in pkgutil.iter_modules(migrations.__path__)]
    return sorted(name for name in found if re.match(r"m\d{4}_", name))


async def migrate(db: AsyncDatabase[dict[str, Any]], dry_run: bool = False) -> list[str]:
    done = {doc["_id"] async for doc in db.schema_migrations.find({}, {"_id": 1})}
    pending = [name for name in names() if name not in done]
    if not dry_run:
        for name in pending:
            await importlib.import_module(f"migrations.{name}").up(db)
            await db.schema_migrations.insert_one({"_id": name, "applied_at": datetime.now(UTC)})
    return pending


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="only list what would run")
    dry_run = parser.parse_args().dry_run
    settings = Settings()
    client: AsyncMongoClient[dict[str, Any]] = AsyncMongoClient(
        settings.mongodb_uri.get_secret_value(), serverSelectionTimeoutMS=10_000
    )
    async with client:
        pending = await migrate(client[settings.mongodb_db_name], dry_run)
    label = "Would run" if dry_run else "Ran"
    print(f"{label} on {settings.mongodb_db_name}: {', '.join(pending) or 'nothing to do'}")


if __name__ == "__main__":
    asyncio.run(main())
