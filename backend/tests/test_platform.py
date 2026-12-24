"""Limits, CORS, errors, migrations and the rule about who may touch the database."""

import ast
import asyncio
import logging
import time
import uuid
from pathlib import Path

import pytest
from conftest import MONGO, error, make_settings
from fastapi.testclient import TestClient
from pymongo import MongoClient
from pymongo.errors import WriteError

from app.main import create_app
from app.models.content import Kind
from app.repositories.base import connect
from migrations import m0001_validators_and_indexes as first
from migrations import m0002_more_sections as second
from migrations.run import migrate

APP = Path(__file__).parent.parent / "app"


def test_health(http):
    response = http.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["version"] == "local"


def test_health_says_when_the_database_is_down(ai):
    broken = make_settings(mongodb_uri="mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300")
    with TestClient(create_app(broken, ai)) as client:
        response = client.get("/health")
    assert response.status_code == 503
    assert "127.0.0.1" not in response.text


@pytest.mark.parametrize(("secret", "state"), [(None, "ready"), ("x" * 32, "wrong_secret")])
def test_health_tells_whether_the_compiler_accepts_us(ai, settings, secret, state):
    changes = {"mongodb_db_name": settings.mongodb_db_name}
    if secret:
        changes["compiler_shared_secret"] = secret
    with TestClient(create_app(make_settings(**changes), ai)) as client:
        for _ in range(50):
            found = client.get("/health").json()["compiler"]
            if found != "starting":
                break
            time.sleep(0.1)
    assert found == state


def test_the_service_can_prepare_a_new_database_itself(ai):
    name = f"texume_test_{uuid.uuid4().hex[:8]}"
    ready = make_settings(mongodb_db_name=name, migrate_on_start=True)
    try:
        for _ in range(2):  # the second start has nothing left to do
            with TestClient(create_app(ready, ai)) as client:
                assert client.get("/health").status_code == 200
        with MongoClient(MONGO) as mongo:
            assert "one_account_per_email" in mongo[name].users.index_information()
            assert mongo[name].schema_migrations.count_documents({}) == 3
    finally:
        with MongoClient(MONGO) as mongo:
            mongo.drop_database(name)


def test_cors_allows_only_the_site(http):
    ask = {
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "authorization",
    }
    good = http.options("/api/v1/profile", headers={"Origin": "http://localhost:3000", **ask})
    bad = http.options("/api/v1/profile", headers={"Origin": "https://evil.example", **ask})
    assert good.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in bad.headers
    refused = http.get("/api/v1/me", headers={"Origin": "http://localhost:3000"})
    assert refused.status_code == 401
    assert refused.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_security_headers_and_request_id(http):
    headers = http.get("/health").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["cache-control"] == "no-store"
    assert len(headers["x-request-id"]) == 16


def test_large_bodies_are_refused(asha):
    response = asha.call("post", "/sections/sort", json={"text": "a" * 1_100_000})
    assert response.status_code == 413

    def chunks():
        for _ in range(12):
            yield b"a" * 100_000

    assert asha.call("post", "/sections/sort", content=chunks()).status_code == 413


def test_requests_per_minute_are_limited(asha):
    codes = [asha.call("get", "/templates").status_code for _ in range(125)]
    assert codes[0] == 200
    assert codes[-1] == 429


def test_requests_per_address_are_limited(http):
    codes = {http.get("/nowhere").status_code for _ in range(305)}
    assert codes == {404, 429}


def test_unexpected_errors_hide_details(http, app, asha, monkeypatch, caplog):
    async def explode(*_):
        raise RuntimeError("mongodb://user:password@host and private text")

    monkeypatch.setattr(app.state.store.templates, "list", explode)
    with caplog.at_level(logging.INFO):
        response = asha.call("get", "/templates", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 500
    assert error(response)["code"] == "server_error"
    assert "password" not in response.text
    assert "password" not in caplog.text
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_logs_hold_no_text_or_tokens(asha, caplog):
    with caplog.at_level(logging.DEBUG, logger="texume"):
        asha.write("hobbies", "Extremely private hobby")
        asha.http.get("/api/v1/me", headers={"Authorization": "Bearer secret-token-value"})
    assert "private hobby" not in caplog.text
    assert "secret-token-value" not in caplog.text
    assert asha.token not in caplog.text


def test_only_repositories_touch_the_database():
    offenders = []
    for path in APP.rglob("*.py"):
        if "repositories" in path.parts:
            continue
        for node in ast.walk(ast.parse(path.read_text())):
            names = []
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""]
            if any(name.split(".")[0] in ("pymongo", "motor") for name in names):
                offenders.append(str(path))
            if isinstance(node, ast.Attribute) and node.attr in ("_collection", "_db"):
                offenders.append(str(path))
    assert offenders == []


def test_migrations_can_run_twice_and_dry_run_changes_nothing():
    name = f"texume_migrate_{uuid.uuid4().hex[:8]}"

    async def steps():
        client, db = connect(MONGO, name)
        async with client:
            planned = await migrate(db, dry_run=True)
            untouched = await db.list_collection_names()
            ran = await migrate(db)
            again = await migrate(db)
            await first.up(db)  # even a forced rerun must be harmless
            indexes = {i["name"] async for i in await db.sections.list_indexes()}
            return planned, untouched, ran, again, indexes

    try:
        planned, untouched, ran, again, indexes = asyncio.run(steps())
    finally:
        with MongoClient(MONGO) as client:
            client.drop_database(name)
    assert (
        planned
        == ran
        == [
            "m0001_validators_and_indexes",
            "m0002_more_sections",
            "m0003_reviews_and_history",
        ]
    )
    assert untouched == []
    assert again == []
    assert "one_section_per_kind" in indexes


def test_section_kinds_match_the_database_rules():
    assert second.KINDS == [kind.value for kind in Kind]


@pytest.mark.parametrize("name", list(first.VALIDATORS))
def test_database_refuses_misshapen_documents(raw_db, name):
    with pytest.raises(WriteError):
        raw_db[name].insert_one({"_id": f"bad-{uuid.uuid4()}", "surprise": True})
