import hashlib
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import pytest
from conftest import MONGO, PASSWORD, PROFILE, Person, error, make_settings
from fastapi.testclient import TestClient

from app.main import create_app

OPEN = {("post", "/api/v1/auth/sign-up"), ("post", "/api/v1/auth/sign-in")}
PRIVATE = [
    ("post", "/auth/sign-out"),
    ("get", "/me"),
    ("put", "/profile"),
    ("get", "/sections"),
    ("post", "/sections/sort"),
    ("post", "/sections/objective/draft"),
    ("put", "/sections/projects"),
    ("post", "/sections/projects/approve"),
    ("post", "/sections/projects/discard"),
    ("post", "/sections/projects/restore"),
    ("get", "/sections/projects/file"),
    ("get", "/templates"),
    ("post", "/templates/import"),
    ("get", "/templates/classic"),
    ("get", "/templates/classic/preview"),
    ("patch", "/templates/x"),
    ("delete", "/templates/x"),
    ("get", "/resumes"),
    ("post", "/resumes"),
    ("get", "/resumes/x"),
    ("put", "/resumes/x"),
    ("delete", "/resumes/x"),
    ("post", "/resumes/x/undo"),
    ("post", "/resumes/x/fill/check"),
    ("post", "/resumes/x/fill"),
    ("post", "/resumes/x/compile"),
    ("post", "/resumes/x/repair"),
    ("post", "/resumes/x/ask"),
    ("put", "/resumes/x/sections"),
    ("post", "/resumes/x/sections/suggest"),
    ("post", "/resumes/x/restore"),
    ("get", "/resumes/x/review"),
    ("post", "/resumes/x/review"),
    ("get", "/versions"),
    ("post", "/versions/x/compile"),
    ("get", "/drafts/profile"),
    ("put", "/drafts/profile"),
]


def test_list_of_private_addresses_is_complete(http):
    paths = http.get("/openapi.json").json()["paths"]
    real = {(m, p) for p, methods in paths.items() for m in methods if p.startswith("/api/")}
    assert real >= OPEN
    assert len(real - OPEN) == len(PRIVATE)


@pytest.mark.parametrize(("method", "path"), PRIVATE)
def test_every_private_address_needs_a_token(http, method, path):
    response = http.request(method.upper(), f"/api/v1{path}")
    assert response.status_code == 401
    assert error(response)["code"] == "sign_in_required"


@pytest.mark.parametrize(
    "header",
    [
        "",
        "Bearer",
        "Bearer ",
        "Bearer nonsense",
        "Bearer a.b.c",
        "Basic abc",
        "Bearer " + "x" * 9000,
    ],
    ids=["empty", "bare", "blank", "word", "junk", "basic", "huge"],
)
def test_bad_tokens_are_refused(http, header):
    response = http.get("/api/v1/me", headers={"Authorization": header})
    assert response.status_code == 401


@pytest.fixture
def production(settings, ai):
    real = make_settings(**PRODUCTION | {"mongodb_db_name": settings.mongodb_db_name})
    with TestClient(create_app(real, ai)) as client:
        yield client


PRODUCTION = {"app_env": "production", "compiler_url": "https://compiler.example.com"}


def sign_in(http, email, password=PASSWORD, **options):
    body = {"email": email, "password": password}
    return http.post("/api/v1/auth/sign-in", json=body, **options)


def sign_up(http, email="new@example.com", password=PASSWORD):
    return http.post("/api/v1/auth/sign-up", json={"email": email, "password": password})


def status_with(http, token):
    return http.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"}).status_code


def test_sign_in_again_reaches_the_same_data(http, asha):
    asha.write("projects", "### Weather Desk | | 2026")
    response = sign_in(http, f"  {asha.email.upper()} ")
    assert response.status_code == 200
    assert response.json()["user_id"] == asha.uid
    assert response.json()["token"] != asha.token
    asha.token = response.json()["token"]
    assert "Weather Desk" in asha.section("projects")["active"]["text"]


def test_wrong_password_and_unknown_email_look_the_same(http, asha):
    wrong = sign_in(http, asha.email, "not the password")
    unknown = sign_in(http, "nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    for response in (wrong, unknown):
        assert error(response)["code"] == "wrong_sign_in"
    assert error(wrong)["message"] == error(unknown)["message"]


def test_one_account_per_email(http, asha, raw_db):
    response = sign_up(http, asha.email.upper())
    assert response.status_code == 409
    assert error(response)["code"] == "email_taken"
    assert raw_db.users.count_documents({"email": asha.email}) == 1


def test_two_sign_ups_at_once_make_one_account(http, raw_db):
    with ThreadPoolExecutor(4) as pool:
        codes = sorted(
            r.status_code for r in pool.map(lambda _: sign_up(http, "race@example.com"), range(4))
        )
    assert codes == [201, 409, 409, 409]
    assert raw_db.users.count_documents({"email": "race@example.com"}) == 1


@pytest.mark.parametrize(
    ("email", "password", "field"),
    [
        ("nope", PASSWORD, "email"),
        ({"$ne": ""}, PASSWORD, "email"),
        ("a@example.com", "short", "password"),
        ("a@example.com", "Password123", "password"),
        ("a.long@example.com", "A.long@example.com", "password"),
        ("a@example.com", "x" * 129, "password"),
        ("a@example.com", {"$ne": ""}, "password"),
    ],
)
def test_bad_sign_ups_are_refused(http, email, password, field):
    response = sign_up(http, email, password)
    assert response.status_code == 422
    assert field in error(response)["fields"]
    if isinstance(password, str):
        assert password not in response.text


def test_passwords_and_tokens_are_not_stored_readably(asha, raw_db):
    account = raw_db.users.find_one({"_id": asha.uid})
    assert account["password_hash"].startswith("$argon2id$")
    assert PASSWORD not in str(account)
    session = raw_db.sessions.find_one({"owner_uid": asha.uid})
    assert session["_id"] == hashlib.sha256(asha.token.encode()).hexdigest()
    assert asha.token not in str(session)
    assert "password" not in str(asha.ok("get", "/me"))
    assert status_with(asha.http, session["_id"]) == 401


def test_logs_hold_no_password_email_or_token(http, caplog):
    with caplog.at_level("DEBUG", logger="texume"):
        person = Person(http)
        sign_in(http, person.email, "wrong password here")
    for secret in (PASSWORD, "wrong password here", person.email, person.token):
        assert secret not in caplog.text


def test_signing_out_ends_only_this_session(http, asha):
    other = sign_in(http, asha.email).json()["token"]
    assert asha.call("post", "/auth/sign-out").status_code == 204
    assert status_with(http, asha.token) == 401
    assert status_with(http, other) == 200


def test_old_sessions_stop_working(http, asha, raw_db):
    session = raw_db.sessions.find_one({"owner_uid": asha.uid})
    length = session["expires_at"] - session["created_at"]
    assert length == timedelta(days=30)
    past = datetime.now(UTC) - timedelta(seconds=1)
    raw_db.sessions.update_one({"_id": session["_id"]}, {"$set": {"expires_at": past}})
    assert status_with(http, asha.token) == 401


def test_guessing_one_password_is_stopped(http, asha, ravi):
    codes = [
        sign_in(http, asha.email, "guess", headers={"X-Forwarded-For": f"10.0.0.{i}"}).status_code
        for i in range(12)
    ]
    assert codes == [401] * 10 + [429] * 2
    assert sign_in(http, asha.email).status_code == 429  # even the right one, for now
    assert sign_in(http, ravi.email).status_code == 200
    assert status_with(http, asha.token) == 200  # and nobody is thrown out


def test_a_right_password_clears_the_count(http, asha):
    for _ in range(3):
        for _ in range(5):
            assert sign_in(http, asha.email, "guess").status_code == 401
        assert sign_in(http, asha.email).status_code == 200


def test_one_address_cannot_try_many_accounts(http):
    codes = [sign_in(http, f"p{i}@example.com", "guess").status_code for i in range(31)]
    assert codes[:30] == [401] * 30
    assert codes[30] == 429


@pytest.mark.parametrize(("password", "accepted"), [("a brand new one", True), ("12345678", False)])
def test_owner_can_set_a_new_password(http, asha, settings, password, accepted):
    run = subprocess.run(
        [sys.executable, "-m", "scripts.set_password", asha.email.upper()],
        input=password + "\n",
        capture_output=True,
        text=True,
        env={
            "MONGODB_URI": MONGO,
            "MONGODB_DB_NAME": settings.mongodb_db_name,
            "COMPILER_URL": "http://unused",
            "COMPILER_SHARED_SECRET": "unused",
        },
    )
    assert password not in run.stdout + run.stderr
    if not accepted:
        assert run.returncode == 1
        assert sign_in(http, asha.email).status_code == 200
        return
    assert run.returncode == 0, run.stderr
    assert status_with(http, asha.token) == 401
    assert sign_in(http, asha.email).status_code == 401
    assert sign_in(http, asha.email, password).status_code == 200


def test_production_hides_the_api_description(production):
    assert production.get("/openapi.json").status_code == 404
    assert production.get("/docs").status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"cors_allowed_origins": []},
        {"cors_allowed_origins": ["*"]},
        {"compiler_url": "http://compiler"},
        {"compiler_shared_secret": "short"},
    ],
)
def test_unsafe_production_settings_stop_the_app(changes):
    make_settings(**PRODUCTION)
    with pytest.raises(ValueError):
        make_settings(**{**PRODUCTION, **changes})


def test_a_new_account_has_no_profile(newcomer):
    me = newcomer.ok("get", "/me")
    assert me["email"] == newcomer.email
    assert me["profile"] is None


def test_profile_is_needed_first(newcomer):
    response = newcomer.call("get", "/sections")
    assert response.status_code == 409
    assert error(response)["code"] == "profile_needed"


def test_profile_is_saved_once_per_user(newcomer, raw_db):
    newcomer.ok("put", "/profile", json=PROFILE)
    newcomer.ok("put", "/profile", json={**PROFILE, "full_name": "  Asha   K Rao "})
    assert raw_db.profiles.count_documents({"owner_uid": newcomer.uid}) == 1
    assert newcomer.ok("get", "/me")["profile"]["full_name"] == "Asha K Rao"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("email", "not-an-email"),
        ("email", {"$gt": ""}),
        ("full_name", ""),
        ("full_name", "   "),
        ("full_name", "x" * 121),
        ("portfolio_url", "javascript:alert(1)"),
        ("github_url", "ftp://example.com"),
        ("github_url", "file:///etc/passwd"),
        ("owner_uid", "someone-else"),
        ("role", "admin"),
        ("_id", "x"),
    ],
)
def test_bad_profile_fields_are_refused(asha, field, value):
    response = asha.call("put", "/profile", json={**PROFILE, field: value})
    assert response.status_code == 422
    assert any(name.startswith(field) for name in error(response)["fields"])


def test_one_user_cannot_reach_another_users_data(asha, ravi, ai, raw_db):
    asha.write("projects", "### Secret project | | 2026")
    resume = asha.ok("post", "/resumes", json={"template_id": "classic"})
    profile = raw_db.profiles.find_one({"owner_uid": asha.uid})
    template = raw_db.templates.insert_one(
        {
            **{k: profile[k] for k in ("owner_uid", "created_at", "updated_at")},
            "name": "Mine",
            "preamble": "secret preamble",
            "section_order": [],
            "revision": 1,
        }
    ).inserted_id
    before = {
        name: raw_db[name].find_one({"owner_uid": asha.uid})
        for name in ("profiles", "sections", "resumes", "templates")
    }

    one = f"/resumes/{resume['id']}"
    attempts = [
        ravi.call("get", one),
        ravi.call("put", one, json={"tex": "stolen", "revision": 1}),
        ravi.call("delete", one),
        ravi.call("post", f"{one}/undo", json={"revision": 1}),
        ravi.call("post", f"{one}/compile"),
        ravi.call("post", f"{one}/repair", json={"revision": 1}),
        ravi.call("post", f"{one}/fill/check", json={"sections": ["projects"]}),
        ravi.call("post", f"{one}/fill", json={"sections": ["projects"], "revision": 1}),
        ravi.call("get", f"/templates/{template}"),
        ravi.call("get", f"/templates/{template}/preview"),
        ravi.call("patch", f"/templates/{template}", json={"name": "x", "revision": 1}),
        ravi.call("delete", f"/templates/{template}"),
        ravi.call("post", "/resumes", json={"template_id": str(template)}),
    ]
    assert [r.status_code for r in attempts] == [404] * len(attempts)
    assert not any("secret" in r.text.lower() for r in attempts)

    assert ravi.section("projects")["active"] is None
    assert ravi.ok("get", "/resumes")["items"] == []
    assert all(t["built_in"] for t in ravi.ok("get", "/templates"))

    after = {
        name: raw_db[name].find_one({"owner_uid": asha.uid})
        for name in ("profiles", "sections", "resumes", "templates")
    }
    assert before == after


@pytest.mark.parametrize("bad_id", ["x", "000000000000000000000000", "%24ne", "[$ne]", "a" * 500])
def test_strange_ids_are_simply_not_found(asha, bad_id):
    assert asha.call("get", f"/resumes/{bad_id}").status_code == 404
    assert asha.call("get", f"/templates/{bad_id}").status_code == 404


def test_operators_never_reach_the_database(asha):
    resume = asha.ok("post", "/resumes", json={"template_id": "classic"})
    for body in (
        {"tex": {"$ne": ""}, "revision": 1},
        {"tex": "x", "revision": {"$gt": 0}},
        {"tex": "x", "revision": 1, "$set": {"owner_uid": "x"}},
        {"tex": "x", "revision": 1, "owner_uid": "x"},
    ):
        assert asha.call("put", f"/resumes/{resume['id']}", json=body).status_code == 422
