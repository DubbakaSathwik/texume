"""For the owner: gives somebody who forgot their password a new one, and signs them out everywhere.

uv run python -m scripts.set_password name@example.com
"""

import argparse
import asyncio
import secrets

from app.core.auth import hash_password
from app.core.config import Settings
from app.repositories import connect, open_store


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    email = parser.parse_args().email.strip().lower()
    settings = Settings()
    client, db = connect(settings.mongodb_uri.get_secret_value(), settings.mongodb_db_name)
    async with client:
        store = open_store(db, settings.ai_daily_limit)
        account = await store.users.by_email(email)
        if not account:
            raise SystemExit("No account has this email.")
        password = secrets.token_urlsafe(9)
        await store.users.set_password(account["_id"], await hash_password(password))
        await store.sessions.close_all(account["_id"])
    print(f"New password: {password}")


if __name__ == "__main__":
    asyncio.run(main())
