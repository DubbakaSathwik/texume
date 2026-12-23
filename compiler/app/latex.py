"""Runs pdfLaTeX on untrusted source inside strict limits."""

import asyncio
import contextlib
import os
import re
import signal
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

CPU_SECONDS = 15
WALL_SECONDS = 60  # generous, because Render's free plan gives 0.1 CPU
MEMORY_BYTES = 250 * 1024 * 1024  # the API shares the 512 MB of Render's free plan
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_PROCESSES = 64
MAX_ERRORS = 5

# pdfTeX's \\pdfobj ignores `openin_any`, so file settings alone cannot protect the service.
# LaTeX therefore runs as this separate user, which cannot read the service's memory,
# environment or private files. The number needs no entry in /etc/passwd.
LATEX_UID = 10001

# The LaTeX process gets only this. The service's own variables are never passed on.
LATEX_ENV = {
    "PATH": "/usr/local/bin:/usr/bin:/bin",
    "LANG": "C.UTF-8",
    "openin_any": "p",  # no absolute paths, parent folders or hidden files
    "openout_any": "p",
    "shell_escape": "f",
    "MKTEXPK": "0",  # never start the font-building scripts
    "MKTEXTFM": "0",
    "MKTEXMF": "0",
    "max_print_line": "1000",
}


@dataclass
class LatexError:
    message: str
    line: int | None = None


@dataclass
class Result:
    pdf: bytes | None = None
    pages: int = 0
    timed_out: bool = False
    errors: list[LatexError] = field(default_factory=list)


def parse_errors(log: str) -> list[LatexError]:
    """Reads `! message` and the `l.<number>` line that follows it."""
    errors: list[LatexError] = []
    lines = log.splitlines()
    for index, text in enumerate(lines):
        if not text.startswith("! ") or "==> Fatal error" in text:
            continue
        message = text[2:].strip()
        if message.startswith("Emergency stop") and errors:
            continue
        line = None
        for follow in lines[index + 1 : index + 30]:
            match = re.match(r"l\.(\d+)", follow)
            if match:
                line = int(match.group(1))
                break
        errors.append(LatexError(message=message[:300], line=line))
        if len(errors) >= MAX_ERRORS:
            break
    return errors


async def _run_once(folder: Path) -> bool:
    """Runs one pass. Returns False when the time limit was reached."""
    command = [
        "nice",  # the API shares this processor and should stay quick
        "-n10",
        "prlimit",
        f"--cpu={CPU_SECONDS}",
        f"--as={MEMORY_BYTES}",
        f"--fsize={MAX_FILE_BYTES}",
        f"--nproc={MAX_PROCESSES}",
        "--core=0",
        "--",
        "setpriv",
        f"--reuid={LATEX_UID}",
        f"--regid={LATEX_UID}",
        "--clear-groups",
        "--no-new-privs",
        "--inh-caps=-all",
        "--",
        "pdflatex",
        "-no-shell-escape",
        "-interaction=nonstopmode",
        "-halt-on-error",
        "main.tex",
    ]
    process = await asyncio.create_subprocess_exec(
        *command,
        cwd=folder,
        env={**LATEX_ENV, "HOME": str(folder), "TEXMFVAR": str(folder)},
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL,
        start_new_session=True,
    )
    try:
        code = await asyncio.wait_for(process.wait(), timeout=WALL_SECONDS)
    except (TimeoutError, asyncio.CancelledError) as stop:
        with contextlib.suppress(ProcessLookupError):
            os.killpg(process.pid, signal.SIGKILL)
        await process.wait()
        if isinstance(stop, asyncio.CancelledError):
            raise
        return False
    return code not in (-signal.SIGXCPU, -signal.SIGKILL)


async def compile_tex(source: str) -> Result:
    with tempfile.TemporaryDirectory(prefix="tex-") as name:
        folder = Path(name)
        (folder / "main.tex").write_text(source, encoding="utf-8")
        os.chown(folder, LATEX_UID, LATEX_UID)
        os.chown(folder / "main.tex", LATEX_UID, LATEX_UID)
        pdf_path = folder / "main.pdf"
        log_path = folder / "main.log"
        for _ in range(2):
            pdf_path.unlink(missing_ok=True)
            if not await _run_once(folder):
                message = "The document took too long to compile."
                return Result(timed_out=True, errors=[LatexError(message)])
            log = ""
            if log_path.exists():
                log = log_path.read_text(encoding="utf-8", errors="replace")
            errors = parse_errors(log)
            if errors or not pdf_path.exists():
                return Result(errors=errors or [LatexError("LaTeX stopped without making a PDF.")])
            if "Rerun to get cross-references" not in log:  # bookmarks alone are not worth it
                break
        pages = re.search(r"Output written on main\.pdf \((\d+) page", log)
        return Result(pdf=pdf_path.read_bytes(), pages=int(pages.group(1)) if pages else 1)
