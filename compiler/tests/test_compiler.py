"""Good, broken and harmful documents, compiled by the real pdfLaTeX."""

import concurrent.futures
import contextlib
import os
import re
import tempfile
from pathlib import Path

import pypdfium2
import pytest
from fastapi.testclient import TestClient

from app import latex
from app.main import create_app

SECRET = "test-secret-that-is-long-enough-123"
HEADERS = {"X-Compiler-Secret": SECRET}


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app(SECRET)) as c:
        yield c


def doc(body: str, preamble: str = "") -> str:
    return (
        f"\\documentclass{{article}}\n{preamble}\n\\begin{{document}}\n{body}\n\\end{{document}}\n"
    )


def send(client, tex: str):
    return client.post("/compile", json={"tex": tex}, headers=HEADERS)


def pdf_text(data: bytes) -> str:
    with contextlib.closing(pypdfium2.PdfDocument(data)) as pdf:
        return "\n".join(page.get_textpage().get_text_bounded() for page in pdf)


@pytest.mark.parametrize(("headers", "caller"), [(HEADERS, "known"), ({}, "unknown")])
def test_health_tells_our_backend_apart(client, headers, caller):
    assert client.get("/health", headers=headers).json() == {"status": "ok", "caller": caller}


def test_good_document_gives_a_readable_pdf(client, tmp_path):
    response = send(client, doc("Hello Asha"))
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["x-page-count"] == "1"
    assert "Hello Asha" in pdf_text(response.content)


def test_page_count(client):
    assert send(client, doc("one\\newpage two\\newpage three")).headers["x-page-count"] == "3"


def test_broken_document_gives_the_line(client):
    response = send(client, doc("fine\n\\nosuchcommand"))
    error = response.json()["error"]
    assert response.status_code == 422
    assert error["code"] == "latex_error"
    assert error["errors"][0]["line"] == 5
    assert "Undefined control sequence" in error["errors"][0]["message"]


def test_missing_end_and_garbage_are_errors_not_crashes(client):
    assert send(client, "\\documentclass{article}\\begin{document}x").status_code == 422
    assert send(client, "not latex at all").status_code == 422


@pytest.mark.parametrize("secret", [None, "", "wrong"])
def test_secret_is_required(client, secret):
    headers = {} if secret is None else {"X-Compiler-Secret": secret}
    response = client.post("/compile", json={"tex": doc("x")}, headers=headers)
    assert response.status_code == 401


def test_service_refuses_to_start_with_a_weak_secret(monkeypatch):
    monkeypatch.delenv("COMPILER_SHARED_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        create_app("short")


def test_size_limits(client):
    assert send(client, "a" * 100_001).status_code == 422
    assert send(client, "a" * 1_000_001).status_code == 413


@pytest.fixture
def secret_file():
    path = Path("/tmp/texume-compiler-secret.txt")
    path.write_text("TOPSECRETVALUE\n")
    path.chmod(0o600)
    yield path
    path.unlink()


READS = {
    "input": r"\input{%s}",
    "openin": r"\newread\f\openin\f=%s \read\f to\x \x",
    "pdfobj": r"\immediate\pdfobj stream file {%s}\pdfrefobj\pdflastobj",
    "filedump": r"\pdffiledump offset 0 length 40 {%s}",
    "md5": r"\pdfmdfivesum file {%s}",
    "filesize": r"\pdffilesize{%s}",
    "verbatim": r"\verbatiminput{%s}",
}


@pytest.mark.parametrize("name", READS)
def test_cannot_read_files_outside_its_folder(client, secret_file, tmp_path, name):
    # Compression off, so any leaked bytes would be visible in the PDF.
    preamble = "\\usepackage{verbatim}\\pdfcompresslevel=0 \\pdfobjcompresslevel=0"
    response = send(client, doc("start " + READS[name] % secret_file + " end", preamble))
    if response.status_code == 200:
        text = pdf_text(response.content)
        assert b"TOPSECRET" not in response.content
        assert "TOPSECRET" not in text
        middle = re.sub(r"\s", "", text).split("start")[1].split("end")[0]
        assert middle == "", f"something was read: {middle}"
    else:
        assert "TOPSECRET" not in response.text


@pytest.mark.parametrize("path", ["/proc/self/environ", "../../etc/passwd", "/etc/passwd"])
def test_cannot_read_system_files(client, path):
    assert send(client, doc(f"\\input{{{path}}}")).status_code == 422


@pytest.mark.parametrize(
    "body",
    [
        r"\immediate\write18{touch /tmp/texume-pwned}",
        r"\input{|touch /tmp/texume-pwned}",
        r"\newwrite\f\immediate\openout\f=/tmp/texume-pwned \immediate\write\f{x}",
        r"\newwrite\f\immediate\openout\f=|touch${IFS}/tmp/texume-pwned \immediate\write\f{x}",
    ],
)
def test_cannot_run_commands_or_write_outside(client, body):
    send(client, doc("x" + body))
    assert not Path("/tmp/texume-pwned").exists()


def test_service_secrets_never_reach_latex(client, monkeypatch, tmp_path):
    monkeypatch.setenv("COMPILER_SHARED_SECRET", "LEAKEDSECRET")
    assert "COMPILER_SHARED_SECRET" not in latex.LATEX_ENV
    # \jobname and similar expand $VAR through kpathsea in some builds
    response = send(client, doc(r"\input{$COMPILER_SHARED_SECRET}"))
    assert "LEAKEDSECRET" not in response.text


def test_endless_loop_is_stopped(client, monkeypatch):
    monkeypatch.setattr(latex, "WALL_SECONDS", 2)
    response = send(client, doc(r"\def\x{\x}\x"))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "timeout"
    assert send(client, doc("still alive")).status_code == 200


def test_cpu_limit_also_stops_a_loop(client, monkeypatch):
    monkeypatch.setattr(latex, "CPU_SECONDS", 1)
    assert send(client, doc(r"\def\x{\x}\x")).status_code == 422


def test_memory_and_output_bombs_are_stopped(client):
    memory = r"\def\a{aaaaaaaaaa}\loop\edef\a{\a\a}\iftrue\repeat"
    assert send(client, doc(memory)).status_code == 422
    output = r"\newwrite\f\immediate\openout\f=big.txt \loop\immediate\write\f{" + "x" * 5000
    assert send(client, doc(output + r"}\iftrue\repeat")).status_code == 422


def test_folders_are_deleted(client, monkeypatch):
    with tempfile.TemporaryDirectory() as parent:
        Path(parent).chmod(0o755)
        monkeypatch.setattr(latex.tempfile, "tempdir", parent)
        assert send(client, doc("ok")).status_code == 200
        send(client, doc("\\broken"))
        assert list(Path(parent).iterdir()) == []


def test_pdfobj_cannot_read_the_service_environment(client):
    """This primitive ignores openin_any, so only the separate user protects us."""
    for pid in (os.getpid(), 1):
        target = f"/proc/{pid}/environ"
        body = rf"x\immediate\pdfobj stream file {{{target}}}\pdfrefobj\pdflastobj"
        response = send(client, doc(body, "\\pdfcompresslevel=0"))
        assert b"PATH=" not in response.content
        assert b"HOME=" not in response.content


def test_latex_runs_as_the_weak_user(client):
    body = r"x\immediate\pdfobj stream file {/proc/self/status}\pdfrefobj\pdflastobj"
    content = send(client, doc(body, "\\pdfcompresslevel=0")).content
    if b"Uid:" in content:  # /proc files can report size 0 and be skipped
        assert b"Uid:\t10001\t10001\t10001\t10001" in content


def test_queue_is_limited(client):
    slow = doc(r"\newcount\n\loop\advance\n1 \ifnum\n<3000000\repeat x")
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        codes = [r.status_code for r in pool.map(lambda _: send(client, slow), range(12))]
    assert codes.count(200) == 6
    assert codes.count(503) == 6
