"""Tests use a real MongoDB and the real compiler.

Start them with scripts/test-services.sh. If one is missing the tests fail; they never skip.
Only the AI provider is replaced, by replies written in each test.
"""

import asyncio
import json
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.core.config import Settings

MONGO = os.environ.get("TEST_MONGODB_URI", "mongodb://127.0.0.1:27018")
COMPILER = os.environ.get("TEST_COMPILER_URL", "http://127.0.0.1:8100")
# Tests use only the values below. A real address in the shell must never reach them.
for name in Settings.model_fields:
    if not name.endswith("_api_key"):
        os.environ.pop(name.upper(), None)

SECRET = "local-test-secret-local-test-secret"

from app.main import create_app  # noqa: E402
from app.repositories.base import connect  # noqa: E402
from migrations.run import migrate  # noqa: E402


class FakeAI:
    """Replies in the order given. An exception in the list is raised instead."""

    def __init__(self):
        self.replies = []
        self.calls = []
        self.opinions = {}

    def will_say(self, *replies):
        self.replies = [json.dumps(r) if isinstance(r, dict) else r for r in replies]
        self.calls = []

    async def complete(self, system, user, image_url=None):
        self.calls.append({"system": system, "user": user, "image_url": image_url})
        assert self.replies, "AI was called more often than the test expected"
        reply = self.replies.pop(0)
        if isinstance(reply, BaseException):
            raise reply
        return reply

    def reviewers(self):
        return {name: Reviewer(self, name) for name in ("gemini", "groq", "nvidia")}

    async def close(self):
        pass


class Reviewer:
    """One service on its own. What each will say is set in `opinions`, by name."""

    def __init__(self, ai, name):
        self.ai, self.name = ai, name

    async def complete(self, system, user, image_url=None):
        self.ai.calls.append({"system": system, "user": user, "by": self.name})
        reply = self.ai.opinions[self.name]
        if isinstance(reply, BaseException):
            raise reply
        return json.dumps(reply)


def make_settings(**changes):
    values = {
        "app_env": "test",
        "mongodb_uri": MONGO,
        "mongodb_db_name": "texume_test",
        "cors_allowed_origins": ["http://localhost:3000"],
        "compiler_url": COMPILER,
        "compiler_shared_secret": SECRET,
        "ai_daily_limit": 1000,
    }
    return Settings(_env_file=None, **{**values, **changes})


@pytest.fixture(scope="session")
def database_name():
    name = f"texume_test_{uuid.uuid4().hex[:8]}"

    async def prepare():
        client, db = connect(MONGO, name)
        async with client:
            await migrate(db)

    asyncio.run(prepare())
    yield name
    with MongoClient(MONGO) as client:
        client.drop_database(name)


@pytest.fixture(scope="session")
def settings(database_name):
    return make_settings(mongodb_db_name=database_name)


@pytest.fixture(scope="session")
def raw_db(database_name):
    """Direct access, for checking what was really stored."""
    with MongoClient(MONGO) as client:
        yield client[database_name]


@pytest.fixture(scope="session")
def ai():
    return FakeAI()


@pytest.fixture(scope="session")
def app(settings, ai):
    return create_app(settings, ai)


@pytest.fixture(scope="session")
def http(app):
    with TestClient(app) as client:
        yield client


@pytest.fixture(autouse=True)
def fresh_limits(app):
    app.state.limiter._hits.clear()
    app.state.password_tries._hits.clear()


PASSWORD = "a long enough password"


class Person:
    """A signed-in user talking to the API."""

    def __init__(self, http, with_profile=True):
        self.http = http
        self.email = f"{uuid.uuid4().hex[:10]}@example.com"
        body = {"email": self.email, "password": PASSWORD}
        response = http.post("/api/v1/auth/sign-up", json=body)
        assert response.status_code == 201, response.text
        self.uid = response.json()["user_id"]
        self.token = response.json()["token"]
        if with_profile:
            self.ok("put", "/profile", json=PROFILE)

    def call(self, method, path, **options):
        headers = {"Authorization": f"Bearer {self.token}", **options.pop("headers", {})}
        return self.http.request(method.upper(), f"/api/v1{path}", headers=headers, **options)

    def ok(self, method, path, **options):
        response = self.call(method, path, **options)
        assert response.status_code < 300, response.text
        if response.content and "json" in response.headers.get("content-type", ""):
            return response.json()
        return response

    def section(self, kind):
        return next(s for s in self.ok("get", "/sections") if s["kind"] == kind)

    def write(self, kind, text):
        revision = self.section(kind)["revision"]
        return self.ok("put", f"/sections/{kind}", json={"text": text, "revision": revision})


PROFILE = {
    "profile_name": "Developer",
    "target_role": "Full-stack developer",
    "full_name": "Asha Rao",
    "email": "asha@example.com",
    "portfolio_url": "asharao.example",
    "github_url": "https://github.com/asharao",
}


@pytest.fixture
def asha(http):
    return Person(http)


@pytest.fixture
def ravi(http):
    return Person(http)


@pytest.fixture
def newcomer(http):
    return Person(http, with_profile=False)


def error(response):
    return response.json()["error"]
