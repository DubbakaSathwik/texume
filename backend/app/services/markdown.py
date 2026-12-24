"""Section files: a small, fixed Markdown shape that can be read back without AI.

### Weather Desk | Live demo | 2026
Link: https://example.com
- Shows city forecasts
"""

import re

from app.models.content import ENTRY_KINDS, TITLES, Entry, Kind, SectionContent

_BULLET = re.compile(r"^\s*(?:[-*•–]|\d+[.)])\s+")


def _field(text: str) -> str:
    return " ".join(text.replace("|", "/").split())


def to_markdown(section: SectionContent) -> str:
    blocks: list[str] = []
    for entry in section.entries:
        if not any(entry.strings()):
            continue
        parts = [_field(entry.title), _field(entry.subtitle), _field(entry.date)]
        while len(parts) > 1 and not parts[-1]:
            parts.pop()
        lines = ["### " + " | ".join(parts)]
        if entry.link:
            lines.append(f"Link: {entry.link}")
        lines += [f"- {point}" for point in entry.points if point]
        blocks.append("\n".join(lines))
    mark = "" if section.kind == Kind.objective else "- "
    items = [f"{mark}{item}" for item in section.items if item]
    if items:
        blocks.append("\n".join(items))
    return "\n\n".join(blocks)


def parse(kind: Kind, text: str) -> SectionContent:
    """Never loses a line: anything unusual becomes a title, a point or an item."""
    section = SectionContent(kind=kind)
    title_line = TITLES[kind].casefold()
    lines = [
        line
        for line in text.replace("\r", "").split("\n")
        if not (re.match(r"^#{1,2}\s", line) and line.lstrip("# ").strip().casefold() == title_line)
    ]
    if kind not in ENTRY_KINDS:
        for line in lines:
            item = _BULLET.sub("", line).lstrip("# ").strip()
            if item:
                section.items.append(item[:1000])
        return section

    entry: Entry | None = None
    for line in lines:
        stripped = line.strip()
        if not stripped:
            entry = None
        elif stripped.startswith("#"):
            parts = [part.strip() for part in stripped.lstrip("#").split("|")]
            parts += [""] * (3 - len(parts))
            entry = Entry(
                title=parts[0][:300], subtitle=parts[1][:300], date=" ".join(parts[2:])[:300]
            )
            section.entries.append(entry)
        elif entry and not entry.link and re.match(r"^link:\s*\S+$", stripped, re.I):
            entry.link = stripped.split(":", 1)[1].strip()[:300]
        elif entry is None:
            entry = _plain_entry(_BULLET.sub("", line).strip())
            section.entries.append(entry)
        else:
            entry.points.append(_BULLET.sub("", line).strip()[:1000])
    return section


def _plain_entry(text: str) -> Entry:
    if len(text) <= 300:
        return Entry(title=text)
    return Entry(points=[text[i : i + 1000] for i in range(0, len(text), 1000)])


def is_structured(kind: Kind, text: str) -> bool:
    """True when the text already has the shape above, so AI is not needed to read it."""
    if kind == Kind.objective:
        return True
    if kind not in ENTRY_KINDS:
        lines = [line for line in text.split("\n") if line.strip()]
        return all(len(line) <= 200 for line in lines)
    blocks = [b.strip() for b in re.split(r"\n\s*\n", text) if b.strip()]
    return bool(blocks) and all(block.startswith("### ") for block in blocks)
