"""Turns an uploaded file into what the AI needs to see its look.

Every file becomes one small, clean JPEG of its first page. A PDF with real text also gets a
written description, because a picture shows the design but only the file has the exact values.

Runs as its own short process with an empty environment and strict limits, because image and PDF
files from strangers can be built to crash or exhaust the program that opens them.
"""

import asyncio
import base64
import contextlib
import io
import resource
import sys
import warnings
from dataclasses import dataclass

from app.core.errors import AppError
from app.services import layout

MAX_SIDE = 1600
END = b"\0"  # between the description and the picture
SECONDS = 30
TYPES = {
    b"%PDF-": "pdf",
    b"\x89PNG\r\n\x1a\n": "png",
    b"\xff\xd8\xff": "jpg",
}


@dataclass(frozen=True)
class Look:
    """A picture, and a written description when the file has real text."""

    layout: str = ""
    image_url: str | None = None


def file_type(data: bytes) -> str | None:
    """Looks at the file's first bytes. The name and the browser's claim are ignored."""
    return next((name for start, name in TYPES.items() if data.startswith(start)), None)


def _convert(data: bytes) -> bytes:
    from PIL import Image

    described = ""
    warnings.simplefilter("error", Image.DecompressionBombWarning)
    Image.MAX_IMAGE_PIXELS = 40_000_000
    if file_type(data) == "pdf":
        import pypdfium2

        page = pypdfium2.PdfDocument(data)[0]
        described = layout.describe(page)
        longest = max(page.get_size())
        image = page.render(scale=min(MAX_SIDE / longest, 4)).to_pil()
    else:
        image = Image.open(io.BytesIO(data), formats=["PNG", "JPEG"])
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    if image.mode in ("RGBA", "LA", "P"):
        image = image.convert("RGBA")
        paper = Image.new("RGBA", image.size, "white")
        image = Image.alpha_composite(paper, image)
    out = io.BytesIO()
    image.convert("RGB").save(out, "JPEG", quality=85)
    return described.encode() + END + out.getvalue()


async def _run(data: bytes, *job: str) -> bytes:
    unreadable = AppError(
        422, "file_unreadable", "We could not read that file. Try another PNG, JPG or PDF."
    )
    process = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "app.services.picture",
        *job,
        env={"PATH": "/usr/bin:/bin", "PYTHONDONTWRITEBYTECODE": "1"},
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        output, _ = await asyncio.wait_for(process.communicate(data), SECONDS)
    except TimeoutError:
        raise unreadable from None
    finally:
        if process.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                process.kill()
            await process.wait()
    if process.returncode != 0 or not output:
        raise unreadable
    return output


def _words(data: bytes) -> bytes:
    import pypdfium2

    pages = pypdfium2.PdfDocument(data)
    return "\f".join(page.get_textpage().get_text_range() for page in pages).encode()


async def pdf_pages(data: bytes) -> list[str]:
    """The text of each page."""
    return (await _run(data, "words")).decode().split("\f")


async def read_look(data: bytes) -> Look:
    if file_type(data) is None:
        raise AppError(415, "wrong_file_type", "Use a PNG, JPG or PDF file.")
    output = await _run(data)
    described, _, picture = output.partition(END)
    return Look(
        layout=described.decode(),
        image_url="data:image/jpeg;base64," + base64.b64encode(picture).decode(),
    )


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3))
    resource.setrlimit(resource.RLIMIT_CPU, (20, 20))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    work = _words if sys.argv[1:] == ["words"] else _convert
    sys.stdout.buffer.write(work(sys.stdin.buffer.read()))
