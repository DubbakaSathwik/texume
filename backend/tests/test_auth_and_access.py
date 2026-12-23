import base64
import datetime
import json
import time

import httpx
import pytest
from conftest import EMULATOR, PROFILE, Person, error, google_sign_in, make_settings
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from google.auth import crypt, jwt

from app.main import create_app

PRIVATE = [
    ("get", "/me"),
    ("put", "/profile"),
    ("get", "/sections"),
    ("post", "/sections/sort"),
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
]


def forged(**changes):
    """An unsigned token, which the emulator accepts, with chosen claims."""

    def part(data):
        return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")

    now = int(time.time())
    claims = {
        "iss": "https://securetoken.google.com/demo-texume",
        "aud": "demo-texume",
        "sub": "someone",
        "user_id": "someone",
        "iat": now - 10,
        "exp": now + 3600,
        "auth_time": now - 10,
        **changes,
    }
    return f"{part({'alg': 'none', 'typ': 'JWT'})}.{part(claims)}."


def test_list_of_private_addresses_is_complete(http):
    paths = http.get("/openapi.json").json()["paths"]
    real = {(m, p) for p, methods in paths.items() for m in methods if p.startswith("/api/")}
    assert len(real) == len(PRIVATE)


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
        "Bearer " + forged(aud="another-project"),
        "Bearer " + forged(iss="https://securetoken.google.com/another-project"),
        "Bearer " + forged(sub=""),
        "Bearer " + "x" * 9000,
    ],
    ids=["empty", "bare", "blank", "word", "junk", "basic", "aud", "iss", "sub", "huge"],
)
def test_bad_tokens_are_refused(http, header):
    response = http.get("/api/v1/me", headers={"Authorization": header})
    assert response.status_code == 401


@pytest.fixture(scope="module")
def google_key():
    """A key pair standing in for Google's, so that real signature checks run."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "test")])
    now = datetime.datetime.now(datetime.UTC)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(1)
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    private = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    return private, certificate.public_bytes(serialization.Encoding.PEM).decode()


@pytest.fixture
def production(monkeypatch, settings, ai, google_key):
    private, certificate = google_key
    monkeypatch.delenv("FIREBASE_AUTH_EMULATOR_HOST")
    monkeypatch.setattr("google.oauth2.id_token._fetch_certs", lambda *_: {"k1": certificate})
    account = {
        "type": "service_account",
        "project_id": "demo-texume",
        "private_key": private,
        "client_email": "test@demo-texume.iam.gserviceaccount.com",
        "token_uri": "https://oauth2.googleapis.com/token",
    }
    real = make_settings(
        **PRODUCTION
        | {
            "mongodb_db_name": settings.mongodb_db_name,
            "firebase_service_account_json": json.dumps(account),
        }
    )
    with TestClient(create_app(real, ai)) as client:
        yield client


PRODUCTION = {
    "app_env": "production",
    "firebase_auth_emulator_host": "",
    "firebase_service_account_json": "{}",
    "compiler_url": "https://compiler.example.com",
}


def signed(private, **changes):
    now = int(time.time())
    claims = {
        "iss": "https://securetoken.google.com/demo-texume",
        "aud": "demo-texume",
        "sub": "signed-user",
        "iat": now - 60,
        "exp": now + 3600,
        "auth_time": now - 60,
        **changes,
    }
    return jwt.encode(crypt.RSASigner.from_string(private, key_id="k1"), claims).decode()


def test_production_checks_signature_expiry_and_project(production, google_key):
    private = google_key[0]
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048).private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    now = int(time.time())

    def status(token):
        headers = {"Authorization": f"Bearer {token}"}
        return production.get("/api/v1/me", headers=headers).status_code

    assert status(signed(private)) == 200
    assert status(signed(private, exp=now - 600, iat=now - 4200)) == 401
    assert status(signed(private, aud="another-project")) == 401
    assert status(signed(private, iss="https://evil.example")) == 401
    assert status(signed(other.decode())) == 401
    assert status(forged()) == 401


def test_production_hides_the_api_description(production):
    assert production.get("/openapi.json").status_code == 404
    assert production.get("/docs").status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"firebase_auth_emulator_host": "localhost:9099"},
        {"cors_allowed_origins": []},
        {"cors_allowed_origins": ["*"]},
        {"compiler_url": "http://compiler"},
        {"compiler_shared_secret": "short"},
        {"firebase_service_account_json": ""},
    ],
)
def test_unsafe_production_settings_stop_the_app(changes):
    make_settings(**PRODUCTION)
    with pytest.raises(ValueError):
        make_settings(**{**PRODUCTION, **changes})


def test_revoked_token_cannot_delete(http):
    person = Person(http)
    resume = person.ok("post", "/resumes", json={"template_id": "classic"})
    response = httpx.post(
        f"http://{EMULATOR}/identitytoolkit.googleapis.com/v1/projects/demo-texume/accounts:update",
        headers={"Authorization": "Bearer owner"},
        json={"localId": person.uid, "validSince": str(int(time.time()) + 60)},
    )
    response.raise_for_status()
    assert person.call("delete", f"/resumes/{resume['id']}").status_code == 401


def test_first_visit_creates_the_user(newcomer, raw_db):
    me = newcomer.ok("get", "/me")
    assert me["email"] == newcomer.email
    assert me["profile"] is None
    assert raw_db.users.find_one({"_id": newcomer.uid})["email"] == newcomer.email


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


def test_same_google_account_is_the_same_user():
    first = google_sign_in("same@example.com")
    assert google_sign_in("same@example.com")["localId"] == first["localId"]
