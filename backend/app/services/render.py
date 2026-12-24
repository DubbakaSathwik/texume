"""Places structured content into a template. AI takes no part in this step."""

import re
from dataclasses import dataclass
from pathlib import Path

from app.models.content import (
    ENTRY_KINDS,
    POINT_KINDS,
    TITLES,
    Entry,
    Flag,
    Header,
    Kind,
    ResumeContent,
    SectionContent,
)
from app.services.design import in_sidebar
from app.services.latex_text import clean, escape, safe_url, short_url

MACROS = ("resumeheader", "entry", "point", "items")
DEFAULT_ORDER = list(Kind)


@dataclass(frozen=True)
class BuiltIn:
    id: str
    name: str
    description: str
    preamble: str


def _load(template_id: str, name: str, description: str) -> BuiltIn:
    folder = Path(__file__).parent.parent / "latex_templates"
    preamble = (folder / f"{template_id}.tex").read_text(encoding="utf-8")
    return BuiltIn(template_id, name, description, preamble)


BUILT_IN = {
    t.id: t
    for t in (
        _load("classic", "Classic", "Left heading, plain lists"),
        _load("centered", "Centered", "Centred name and headings"),
        _load("banner", "Banner", "Dark band behind the name"),
    )
}


def _link(url: str, label: str) -> str:
    target = safe_url(url)
    return rf"\href{{{target}}}{{{escape(label)}}}" if target else escape(label)


def _header(header: Header) -> str:
    contact: list[str] = []
    if header.email:
        contact.append(escape(header.email))
    for url in (header.portfolio_url, header.github_url):
        if url:
            contact.append(_link(url, short_url(url)))
    joined = r" \textbar{} ".join(contact)
    return rf"\resumeheader{{{escape(header.name)}}}{{{escape(header.role)}}}{{{joined}}}"


def _entry(entry: Entry) -> list[str]:
    title = _link(entry.link, entry.title) if entry.link else escape(entry.title)
    lines = []
    if entry.title or entry.subtitle or entry.date:
        lines.append(rf"\entry{{{title}}}{{{escape(entry.subtitle)}}}{{{escape(entry.date)}}}")
    lines += [rf"\point{{{escape(point)}}}" for point in entry.points if clean(point)[0]]
    return lines


def _section(section: SectionContent) -> list[str]:
    lines = ["", rf"\section{{{escape(TITLES[section.kind])}}}"]
    for entry in section.entries:
        lines += _entry(entry)
    items = [escape(item) for item in section.items if clean(item)[0]]
    if items and section.kind == Kind.objective:
        lines.append(rf"{{{' '.join(items)}\par}}")
    elif items and section.kind in ENTRY_KINDS | POINT_KINDS:
        lines += [rf"\point{{{item}}}" for item in items]
    elif items and all(len(item) <= 40 and ":" not in item for item in items):
        lines.append(rf"\items{{{', '.join(items)}}}")
    else:
        lines += [rf"\items{{{item}}}" for item in items]
    return lines


def render(preamble: str, content: ResumeContent, order: list[Kind] | None = None) -> str:
    by_kind = {section.kind: section for section in content.sections if not section.empty}
    wanted = list(dict.fromkeys([*(order or []), *DEFAULT_ORDER]))
    lines = [preamble.rstrip(), "", r"\begin{document}", _header(content.header)]
    aside = in_sidebar(preamble)
    if aside is None:
        for kind in wanted:
            lines += _section(by_kind[kind]) if kind in by_kind else []
    else:
        lines += ["", r"\begin{resumecolumns}"]
        for name, own in (("resumesidebar", True), ("resumemain", False)):
            lines.append(rf"\begin{{{name}}}")
            for kind in wanted:
                if kind in by_kind and (kind in aside) is own:
                    lines += _section(by_kind[kind])
            lines += ["", rf"\end{{{name}}}"]
        lines.append(r"\end{resumecolumns}")
    lines += ["", r"\end{document}", ""]
    return "\n".join(lines)


def removed_characters(content: ResumeContent) -> list[Flag]:
    """Says so when a letter cannot be printed, instead of dropping it silently."""
    flags: list[Flag] = []

    def look(text: str, kind: Kind | None) -> None:
        removed = clean(text)[1]
        if removed:
            flags.append(
                Flag(kind="removed_characters", section=kind, text=text, values=sorted(removed))
            )

    header = content.header
    for text in (header.name, header.role, header.email):
        look(text, None)
    for section in content.sections:
        for entry in section.entries:
            for text in entry.strings():
                look(text, section.kind)
        for item in section.items:
            look(item, section.kind)
    return flags


def sample_words() -> list[str]:
    texts = [SAMPLE.header.name, SAMPLE.header.role, SAMPLE.header.email]
    for section in SAMPLE.sections:
        texts += [TITLES[section.kind], *section.items]
        texts += [text for entry in section.entries for text in entry.strings()]
    return [word for text in texts for word in text.split()]


def preamble_problem(preamble: str) -> str | None:
    """Checks the few rules a template must follow so that content can be placed in it."""
    code = re.sub(r"(?<!\\)%.*", "", preamble)
    if r"\documentclass" not in code:
        return "It must start with \\documentclass."
    if r"\begin{document}" in code or r"\end{document}" in code:
        return "It must stop before \\begin{document}."
    if re.search(r"\\(includegraphics|includepdf|pdfximage)\b", code):
        return "It must use real text, not a picture of the resume."
    for name in MACROS:
        pattern = rf"\\(?:(?:re)?newcommand|providecommand)\*?\s*\{{?\\{name}\b|\\def\\{name}\b"
        if not re.search(pattern, code):
            return f"It must define \\{name}."
    return None


SAMPLE = ResumeContent(
    header=Header(
        name="Asha Rao",
        role="Full-stack developer",
        email="asha@example.com",
        portfolio_url="https://asharao.example",
        github_url="https://github.com/asharao",
    ),
    sections=[
        SectionContent(
            kind=Kind.projects,
            entries=[
                Entry(
                    title="Weather Desk",
                    subtitle="Live demo",
                    date="2026",
                    points=[
                        "Shows city forecasts from a public API",
                        "Saves favourite places for each user",
                    ],
                )
            ],
        ),
        SectionContent(
            kind=Kind.experience,
            entries=[
                Entry(
                    title="Web intern",
                    subtitle="Campus Lab",
                    date="Summer 2026",
                    points=["Built the event sign-up pages"],
                )
            ],
        ),
        SectionContent(
            kind=Kind.education,
            entries=[Entry(title="B.E. Computer Science and IT", date="2024 to 2028")],
        ),
        SectionContent(kind=Kind.tech_stack, items=["Python", "FastAPI", "React", "MongoDB"]),
    ],
)
