"""The website and the API at one address."""

import gzip

import pytest
from conftest import make_settings
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture(scope="module")
def site(tmp_path_factory, ai, settings):
    folder = tmp_path_factory.mktemp("site")
    files = {
        "index.html": "<h1>Home</h1>",
        "404.html": "<h1>Not here</h1>",
        "editor/index.html": "<h1>Editor</h1>",
        "_next/static/a.js": "let a",
    }
    for name, text in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    (folder / "_next/static/a.js.gz").write_bytes(gzip.compress(b"let a"))
    (folder.parent / "private.txt").write_text("private")
    config = make_settings(
        mongodb_db_name=settings.mongodb_db_name,
        site_folder=str(folder),
        cors_allowed_origins=[],
        address_requests_per_minute=5,
    )
    with TestClient(create_app(config, ai), follow_redirects=False) as client:
        yield client


def test_pages_and_api_share_one_address(site):
    assert "Home" in site.get("/").text
    assert "Editor" in site.get("/editor/").text
    assert site.get("/health").json()["status"] == "ok"
    assert site.get("/api/v1/me").status_code == 401


def test_an_address_without_its_slash_is_corrected_and_keeps_its_question(site):
    response = site.get("/editor?id=5")
    assert response.status_code == 307
    assert response.headers["location"] == "/editor/?id=5"


def test_unknown_addresses(site):
    page = site.get("/nothing")
    assert page.status_code == 404
    assert "Not here" in page.text
    assert site.get("/api/v1/nothing").json()["error"]["code"] == "not_found"


@pytest.mark.parametrize("path", ["/../private.txt", "/%2e%2e/private.txt", "/..%2fprivate.txt"])
def test_files_outside_the_site_are_not_served(site, path):
    response = site.get(path)
    assert response.status_code == 404
    assert "private" not in response.text


def test_compressed_copies(site):
    small = site.get("/_next/static/a.js")
    assert small.headers["content-encoding"] == "gzip"
    assert small.headers["content-type"].startswith("text/javascript")
    assert small.text == "let a"
    whole = site.get("/_next/static/a.js", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in whole.headers
    assert whole.text == "let a"


def test_headers(site):
    page, script, api = (site.get(p) for p in ("/", "/_next/static/a.js", "/health"))
    assert page.headers["cache-control"] == "no-cache"
    assert page.headers["x-frame-options"] == "DENY"
    assert "immutable" in script.headers["cache-control"]
    assert api.headers["cache-control"] == "no-store"
    assert "default-src 'none'" in api.headers["content-security-policy"]


def test_the_sites_files_do_not_use_up_the_request_limit(site):
    address = {"X-Forwarded-For": "203.0.113.9"}
    assert {site.get("/", headers=address).status_code for _ in range(20)} == {200}
    codes = [site.get("/api/v1/me", headers=address).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]


def test_production_accepts_the_built_in_site_and_compiler():
    values = {"app_env": "production", "cors_allowed_origins": [], "site_folder": "/srv/site"}
    make_settings(**values, compiler_url="http://127.0.0.1:8123")
    with pytest.raises(ValueError, match="COMPILER_URL"):
        make_settings(**values, compiler_url="http://compiler.example.com")
    with pytest.raises(ValueError, match="SITE_FOLDER"):
        make_settings(**{**values, "site_folder": ""}, compiler_url="http://127.0.0.1:8123")
