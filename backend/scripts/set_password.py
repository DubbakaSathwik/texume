"""For the owner: gives somebody who forgot their password a new one, and signs them out everywhere.

uv run python -m scripts.set_password name@example.com
"""

import argparse
import asyncio
import getpass
import sys

from pydantic import ValidationError

from app.api.schemas import SignUpIn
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
        # Typed without showing it. The check for a terminal lets a test send it instead.
        ask = getpass.getpass if sys.stdin.isatty() else input
        try:
            chosen = SignUpIn(email=email, password=ask("New password: "))
        except ValidationError as error:
            raise SystemExit(error.errors()[0]["msg"]) from None
        password = chosen.password.get_secret_value()
        await store.users.set_password(account["_id"], await hash_password(password))
        await store.sessions.close_all(account["_id"])
    print("Done. They can now sign in with the new password.")


if __name__ == "__main__":
    asyncio.run(main())
