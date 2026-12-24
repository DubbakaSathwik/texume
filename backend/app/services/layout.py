"""Describes the look of a PDF page in words: every line with its place, font, size and colour.

Runs only inside the short, limited process of picture.py.
"""

import ctypes
from collections import Counter
from dataclasses import dataclass
from typing import Any

MM = 25.4 / 72  # one point in millimetres
MAX_LINES = 90
MAX_SHAPES = 40
MIN_LETTERS = 40  # fewer means a scan, which has to be looked at


@dataclass
class _Run:
    font: str
    size: float
    colour: str
    left: float
    right: float
    base: float
    text: str


def _font(raw: Any, page: Any, index: int) -> str:
    buffer = ctypes.create_string_buffer(120)
    flags = ctypes.c_int()
    raw.FPDFText_GetFontInfo(page, index, buffer, len(buffer), ctypes.byref(flags))
    name = buffer.value.decode("utf-8", "replace")
    return name.split("+", 1)[-1] or "unknown"


def _size(raw: Any, page: Any, index: int) -> float:
    matrix = raw.FS_MATRIX()
    raw.FPDFText_GetMatrix(page, index, ctypes.byref(matrix))
    tall = float((matrix.c**2 + matrix.d**2) ** 0.5) or 1.0
    return round(float(raw.FPDFText_GetFontSize(page, index)) * tall, 1)


def _hex(call: Any, item: Any, *more: Any) -> str:
    parts = [ctypes.c_uint() for _ in range(4)]
    call(item, *more, *(ctypes.byref(part) for part in parts))
    return "#{:02x}{:02x}{:02x}".format(*(part.value for part in parts[:3]))


def _runs(raw: Any, page: Any) -> list[_Run]:
    """Neighbouring letters on one line that share a font, a size and a colour."""
    runs: list[_Run] = []
    for index in range(min(raw.FPDFText_CountChars(page), 12_000)):
        letter = chr(raw.FPDFText_GetUnicode(page, index) or 32)
        if not letter.isprintable() or raw.FPDFText_IsGenerated(page, index) == 1:
            if letter == " " and runs:
                runs[-1].text += " "
            continue
        edges = [ctypes.c_double() for _ in range(4)]
        raw.FPDFText_GetCharBox(page, index, *(ctypes.byref(edge) for edge in edges))
        x, y = ctypes.c_double(), ctypes.c_double()
        raw.FPDFText_GetCharOrigin(page, index, ctypes.byref(x), ctypes.byref(y))
        run = _Run(
            _font(raw, page, index),
            _size(raw, page, index),
            _hex(raw.FPDFText_GetFillColor, page, index),
            edges[0].value,
            edges[1].value,
            y.value,
            letter,
        )
        last = runs[-1] if runs else None
        near = (
            last and abs(last.base - run.base) < 1 and -2 < run.left - last.right < run.size * 1.5
        )
        same = last and (last.font, last.size, last.colour) == (run.font, run.size, run.colour)
        if last and near and (same or not letter.strip()):
            last.text += letter
            last.right = max(last.right, run.right)
        else:
            runs.append(run)
    return [run for run in runs if run.text.strip()]


def _shapes(raw: Any, page: Any, height: float) -> list[str]:
    """Lines and filled boxes, such as the rule under a heading or a band behind the name."""
    found = []
    for item in page.get_objects(filter=(raw.FPDF_PAGEOBJ_PATH,), max_depth=3):
        left, bottom, right, top = item.get_bounds()
        wide, tall = right - left, top - bottom
        if wide < 15 and tall < 15:
            continue
        kind = "rule" if min(wide, tall) < 3 else "box"
        fill, stroke = ctypes.c_int(), ctypes.c_int()
        raw.FPDFPath_GetDrawMode(item, ctypes.byref(fill), ctypes.byref(stroke))
        if not fill.value and not stroke.value:
            continue  # invisible
        colour = _hex(
            raw.FPDFPageObj_GetFillColor if fill.value else raw.FPDFPageObj_GetStrokeColor, item
        )
        found.append(
            f"{kind} x={left:.0f}..{right:.0f} y={height - top:.0f} height={tall:.1f} {colour}"
        )
    return found


def describe(page: Any) -> str:
    """An empty answer means the page has too little text and must be looked at instead."""
    import pypdfium2.raw as raw

    width, height = page.get_size()
    runs = _runs(raw, page.get_textpage())
    if sum(len(run.text) for run in runs) < MIN_LETTERS:
        return ""
    runs.sort(key=lambda run: (round(height - run.base), run.left))
    lines: list[list[_Run]] = []
    for run in runs:
        if lines and abs(lines[-1][0].base - run.base) < 2:
            lines[-1].append(run)
        else:
            lines.append([run])

    sizes: Counter[str] = Counter()
    for run in runs:
        sizes[f"{run.font} {run.size}pt"] += len(run.text)
    out = [
        f"Page {width:.0f} x {height:.0f} pt. y is measured from the top.",
        "Most used fonts: " + ", ".join(name for name, _ in sizes.most_common(4)),
        f"Margins: left {min(r.left for r in runs) * MM:.0f} mm, "
        f"right {(width - max(r.right for r in runs)) * MM:.0f} mm, "
        f"top {(height - max(r.base + r.size * 0.7 for r in runs)) * MM:.0f} mm",
        "",
        "Lines:",
    ]
    for line in lines[:MAX_LINES]:
        line.sort(key=lambda run: run.left)
        parts = [
            f"[x={r.left:.0f}..{r.right:.0f} {r.font} {r.size}pt {r.colour}] {r.text.strip()[:40]}"
            for r in line[:8]
        ]
        left, right = line[0].left, line[-1].right
        centred = abs(left + right - width) < 12 and right - left < 0.8 * width
        place = " centred" if centred else ""
        out.append(f"y={height - line[0].base:.0f}{place} " + " ".join(parts))
    shapes = _shapes(raw, page, height)[:MAX_SHAPES]
    return "\n".join([*out, "", "Shapes:", *(shapes or ["none"])])
