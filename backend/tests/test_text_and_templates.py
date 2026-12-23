"""Escaping, Markdown, fact checks and the three templates, compiled by the real compiler."""

import re
import subprocess

import httpx
import pytest
from conftest import COMPILER, SECRET

from app.models.content import Entry, Header, Kind, ResumeContent, SectionContent
from app.services import facts, render
from app.services.latex_text import _EXTRA, clean, escape, safe_url
from app.services.markdown import is_structured, parse, to_markdown


def compile_pdf(tex, tmp_path):
    response = httpx.post(
        f"{COMPILER}/compile", json={"tex": tex}, headers={"X-Compiler-Secret": SECRET}, timeout=60
    )
    assert response.status_code == 200, response.text
    path = tmp_path / "out.pdf"
    path.write_bytes(response.content)
    text = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True)
    return re.sub(r"\s+", " ", text.stdout), int(response.headers["x-page-count"])


NASTY = [
    r"R&D 100% $5 #1 a_b {x} ~home^2 \input{/etc/passwd} <b>bold</b>",
    r"\end{document} \write18{ls} $$ \\ %%% &&& ###",
    "a -- b --- c ``quoted'' ,,low'' ?` !` \"plain\" 'single' [x] | * =",
    "José Müller-Łukasz Çelik Øyvind Đorđe Žižek “smart” ‘quotes’ – — …",
    "A" * 200,
    "https://example.com/a_b?x=1&y=2#z%20q",
]
HEADERS = {
    "nasty": Header(
        name="Zoë & Søn_100% #1",
        role="C# / C++ {dev} ~ ^",
        email="a_b%c@example.com",
        portfolio_url="https://example.com/~me/a_b?x=1&y=100%25#top",
        github_url="github.com/a_b",
    ),
    "only a name": Header(name="Asha Rao"),
}


def long_content():
    entry = Entry(title="Role", subtitle="Company", date="2020 to 2021", points=["Did work"] * 8)
    return [SectionContent(kind=k, entries=[entry] * 9) for k in list(Kind)[:3]]


def nasty_content():
    entries = [
        Entry(title=t, subtitle=t, date="50% & more_", link=NASTY[5], points=NASTY) for t in NASTY
    ]
    return [
        SectionContent(kind=Kind.projects, entries=entries),
        SectionContent(kind=Kind.tech_stack, items=NASTY),
        SectionContent(kind=Kind.hobbies, items=["C#", "R&D"]),
    ]


def partial_content():
    return [
        SectionContent(kind=Kind.projects, entries=[Entry(title="Only a title")]),
        SectionContent(kind=Kind.experience, entries=[Entry(points=["Only a point"])]),
        SectionContent(kind=Kind.education, entries=[Entry(date="2026")]),
        SectionContent(kind=Kind.certificates),
        SectionContent(kind=Kind.certificates, items=["A loose item"]),
    ]


@pytest.mark.parametrize("template", list(render.BUILT_IN))
@pytest.mark.parametrize("header", list(HEADERS))
@pytest.mark.parametrize(
    "sections", [list, long_content, nasty_content, partial_content], ids=lambda f: f.__name__
)
def test_templates_compile_with_any_content(template, header, sections, tmp_path):
    content = ResumeContent(header=HEADERS[header], sections=sections())
    tex = render.render(render.BUILT_IN[template].preamble, content)
    text, pages = compile_pdf(tex, tmp_path)
    assert content.header.name in text
    if sections is long_content:
        assert pages > 1
    if sections is nasty_content:
        assert r"R&D 100% $5 #1 a_b {x} ~home^2 \input{/etc/passwd} <b>bold</b>" in text
        assert "a -- b --- c" in text
        assert "C#, R&D" in text
    if sections is list:
        assert "Projects" not in text


@pytest.mark.parametrize("template", list(render.BUILT_IN))
def test_sample_is_one_page_in_reading_order(template, tmp_path):
    tex = render.render(render.BUILT_IN[template].preamble, render.SAMPLE)
    text, pages = compile_pdf(tex, tmp_path)
    assert pages == 1
    expected = [
        "Asha Rao",
        "asha@example.com",
        "Projects",
        "Weather Desk",
        "Experience",
        "Campus Lab",
        "Education",
        "Tech stack",
        "Python, FastAPI, React, MongoDB",
    ]
    places = [text.index(part) for part in expected]
    assert places == sorted(places)


def test_every_supported_letter_prints(tmp_path):
    letters = "".join(sorted(_EXTRA)) + "".join(chr(c) for c in range(0xA1, 0x100) if c != 0xAD)
    assert clean(letters)[1] == set()
    content = ResumeContent(
        header=Header(name="x"),
        sections=[SectionContent(kind=Kind.hobbies, items=[letters[:100], letters[100:]])],
    )
    compile_pdf(render.render(render.BUILT_IN["classic"].preamble, content), tmp_path)


def test_unprintable_letters_are_reported_not_hidden():
    content = ResumeContent(
        header=Header(name="Asha ఆశ"), sections=[SectionContent(kind=Kind.hobbies, items=["Go 🎉"])]
    )
    flags = render.removed_characters(content)
    assert [f.text for f in flags] == ["Asha ఆశ", "Go 🎉"]
    assert "🎉" in flags[1].values


@pytest.mark.parametrize(
    "url",
    ["javascript:alert(1)", "file:///etc/passwd", "ftp://a.example", "nothing", "http://", "a b"],
)
def test_unsafe_links_are_not_links(url):
    assert safe_url(url) is None


def test_link_cannot_break_out():
    target = safe_url(r"https://example.com/}\input{x}\\^~ $")
    assert target is not None
    assert not re.search(r"[{}^~$ ]|\\[^%#&_]", target)
    assert escape("a\\b") == r"a\textbackslash{}b"


def test_markdown_round_trip():
    section = SectionContent(
        kind=Kind.projects,
        entries=[
            Entry(
                title="Weather Desk",
                date="2026",
                link="https://example.com",
                points=["One", "Two"],
            ),
            Entry(title="Second", subtitle="Detail"),
        ],
    )
    text = to_markdown(section)
    assert text.startswith("### Weather Desk |  | 2026\nLink: https://example.com\n- One")
    assert parse(Kind.projects, text) == section
    assert is_structured(Kind.projects, text)


@pytest.mark.parametrize("kind", list(Kind))
def test_parsing_loses_no_words(kind):
    text = (
        "Weather Desk. A weather website\nMade with React\n\n* Second project\n1. numbered\n"
        "## Odd heading\nLink: not a link here\nplain | pipes | here | extra\n" + "long " * 100
    )
    section = parse(kind, text)
    kept = " ".join([*(s for e in section.entries for s in e.strings()), *section.items])
    words = re.findall(r"[a-z]+", text.lower())
    assert [w for w in words if w not in kept.lower()] == []


def check(section, source):
    return [v for flag in facts.check_section(section, source) for v in flag.values]


def test_invented_facts_are_flagged():
    source = "Built Weather Desk in January 2026 with React. Interned at Campus Lab, 1,200 users."
    good = SectionContent(
        kind=Kind.projects,
        entries=[
            Entry(
                title="Weather Desk",
                date="Jan 2026",
                points=["Built with React for 1200 users", "Interned at Campus Lab"],
            )
        ],
    )
    assert check(good, source) == []
    bad = SectionContent(
        kind=Kind.projects,
        entries=[
            Entry(
                title="Weather Desk Pro",
                subtitle="Google",
                date="Feb 2025",
                link="https://fake.example",
                points=["Raised usage by 40%", "Deployed on AWS", "Led with Kubernetes"],
            )
        ],
    )
    found = check(bad, source)
    for value in ("Pro", "Google", "Feb", "2025", "40", "AWS", "Kubernetes"):
        assert value in found
    skills = SectionContent(kind=Kind.tech_stack, items=["React", "docker"])
    assert check(skills, source) == ["docker"]


def test_similar_numbers_are_not_the_same():
    section = SectionContent(kind=Kind.education, entries=[Entry(title="CGPA", points=["9.1"])])
    assert check(section, "CGPA 9 and 1 award") == ["9.1"]


def test_lost_lines_are_reported():
    source = "Built Weather Desk with React.\nWon the state chess championship twice."
    assert facts.not_placed(source, "Weather Desk, built with React") == [
        "Won the state chess championship twice."
    ]
