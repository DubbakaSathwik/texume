"""Turns an uploaded file into what the AI needs to see its look.

A PDF with real text becomes a written description of its first page, which is exact and does not
need an AI that can see. An image, or a scanned PDF, becomes one small, clean JPEG.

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
LAYOUT = b"layout\n"
SECONDS = 30
TYPES = {
    b"%PDF-": "pdf",
    b"\x89PNG\r\n\x1a\n": "png",
    b"\xff\xd8\xff": "jpg",
}


@dataclass(frozen=True)
class Look:
    """Either a written description or a picture."""

    layout: str = ""
    image_url: str | None = None


def file_type(data: bytes) -> str | None:
    """Looks at the file's first bytes. The name and the browser's claim are ignored."""
    return next((name for start, name in TYPES.items() if data.startswith(start)), None)


def _convert(data: bytes) -> bytes:
    from PIL import Image

    warnings.simplefilter("error", Image.DecompressionBombWarning)
    Image.MAX_IMAGE_PIXELS = 40_000_000
    if file_type(data) == "pdf":
        import pypdfium2

        page = pypdfium2.PdfDocument(data)[0]
        described = layout.describe(page)
        if described:
            return LAYOUT + described.encode()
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
    return out.getvalue()


async def read_look(data: bytes) -> Look:
    unreadable = AppError(
        422, "file_unreadable", "We could not read that file. Try another PNG, JPG or PDF."
    )
    if file_type(data) is None:
        raise AppError(415, "wrong_file_type", "Use a PNG, JPG or PDF file.")
    process = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "app.services.picture",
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
    if output.startswith(LAYOUT):
        return Look(layout=output.removeprefix(LAYOUT).decode())
    return Look(image_url="data:image/jpeg;base64," + base64.b64encode(output).decode())


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3))
    resource.setrlimit(resource.RLIMIT_CPU, (20, 20))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    sys.stdout.buffer.write(_convert(sys.stdin.buffer.read()))
