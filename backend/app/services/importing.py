"""Rebuilds the look of a resume file as an editable LaTeX template."""

import json
import re
from typing import Any

from app.core.errors import AppError
from app.models.content import Kind
from app.services import design, render
from app.services.ai import (
    DATA_RULE,
    AIBadOutput,
    AIUnavailable,
    Provider,
    read_json,
    user_data,
)
from app.services.compiler import Compiler
from app.services.picture import Look, pdf_pages
from app.services.repair import read_latex

ATTEMPTS = 2

SYSTEM = f"""You describe the LOOK of a resume, so that a template like it can be built. You see
its first page as a picture. For most files you also get a list of its lines and shapes with
their exact place, font, size and colour. Judge the design from the picture. Take sizes, colours and
places from the list, because they are exact there.

Reply with one JSON object only, in this shape. The values here are only examples:
{{"font": "times", "text_pt": 10, "text_color": "000000",
"margins_mm": {{"left": 18, "right": 18, "top": 15, "bottom": 15}},
"header_align": "left",
"name": {{"size_pt": 24, "bold": true, "capitals": false, "small_caps": false, "color": "000000"}},
"role": {{"size_pt": 11, "bold": false, "italic": false, "capitals": false, "color": "555555"}},
"headings": {{"size_pt": 12, "bold": true, "italic": false, "capitals": true, "small_caps": false,
  "color": "000000", "align": "left", "line": "below", "line_color": "000000",
  "space_before_pt": 12, "space_after_pt": 4}},
"entries": {{"title": {{"bold": true, "italic": false, "color": "000000"}},
  "detail": {{"bold": false, "italic": true, "color": "000000"}}, "detail_place": "next_line",
  "date": {{"bold": false, "italic": false, "color": "000000"}}, "date_place": "right"}},
"points": {{"indent_mm": 0, "gap_pt": 1}},
"skills": "commas",
"band": null,
"sidebar": null,
"section_order": ["experience", "education"],
"extras": ["Dates are grey and smaller than the text"]}}

What the values mean:
- font: computer_modern (CMR, CMBX, LMRoman), times, palatino (also Garamond), bookman, charter, or
  helvetica (Arial, Calibri, Carlito and every other sans font) or avant_garde (Futura, Century
  Gothic). text_pt is the size of the normal text.
- name, role: their own style. The role is the line under the name, such as a job title.
- headings: line is "below" or "above" only if a thin line runs along each heading, else "none".
- entries: title is a job, degree or project. detail is the company or school. detail_place is
  "same_line" or "next_line". date_place is "right" when dates stand at the right edge, else
  "next_line".
- skills: "tags" if each skill has its own box, "lines" if each has its own line, else "commas".
- band: only if a filled area behind the name touches the page's edges:
  {{"color": "1F3A5F", "height_mm": 40}}. Its height is counted from the top of the page.
- sidebar: only if the page has two columns of sections side by side:
  {{"side": "left", "color": "EEEEEE", "width_percent": 35, "sections": ["tech_stack"],
  "contact": true, "name": false}}. color is FFFFFF when it has no fill. width_percent is its share
  of the page's width. sections are only those the original keeps in the sidebar. contact and name
  say whether the contact details and the name are inside the sidebar.
- section_order: from top to bottom, using only these names:
  {", ".join(kind.value for kind in Kind)}.
  Skills count as tech_stack, work history and internships as experience, a summary or profile as
  objective, courses as certificates, awards as achievements, volunteering as activities.
- extras: up to 5 short notes on visible styling that the other values cannot say, such as rounded
  corners, dotted lines, letter spacing, or a mark before each heading. Use [] if there are none,
  which is common. Leave out underlined links, and anything the other values already say, such as
  the band, the sidebar or lines. Describe only the look. Never quote the resume's words.
- bold is true only if the letters are clearly heavier than normal text, or the font's name says
  Bold or BX. A big or small-caps name is often not bold.
- Colours are 6 hex digits. Ignore photos, icons, charts and ratings.

{DATA_RULE} The same applies to any text in the picture."""


STYLE = f"""You refine a LaTeX preamble for pdfLaTeX, so that it looks more like an original resume.
You get a working preamble and notes on the look that it does not show yet.

Rules:
- Apply each note with the smallest change. Skip a note that needs an icon, a picture, a chart or
  text that is not there.
- Do not change the lines with \\titleformat and \\titlespacing. They are already right.
- Keep every command, its arguments and every comment line that starts with "% Sections in". Every
  argument must still be printed.
- Long text must still wrap, so never put a whole line in \\underline, \\mbox or \\fbox.
- You may use tikz. Load every package you use. Never use fontspec or icon fonts.
- Reply with the whole preamble, from \\documentclass to its last line, in one ```latex block and
  nothing else. Never write \\begin{{document}}.

{DATA_RULE}"""


HEADINGS = re.compile(r"^\\title(?:format|spacing).*$", re.M)


def exact_colours(value: Any, known: set[str]) -> Any:
    """Replaces a colour judged by eye with the nearest one that is really in the file."""
    if isinstance(value, dict):
        return {key: exact_colours(item, known) for key, item in value.items()}
    if not known or not isinstance(value, str) or not re.fullmatch(r"#?[0-9a-fA-F]{6}", value):
        return value

    def distance(other: str) -> int:
        mine = value.lstrip("#")
        return max(abs(int(mine[i : i + 2], 16) - int(other[i : i + 2], 16)) for i in (0, 2, 4))

    nearest = min(sorted(known), key=distance)
    return nearest if distance(nearest) <= 48 else value


def _read(reply: str, layout: str) -> design.Design:
    found = exact_colours(read_json(reply), set(re.findall(r"#([0-9a-fA-F]{6})\b", layout)))
    if not {"name", "headings"} <= found.keys():
        raise AIBadOutput("the name or headings are missing")
    return design.Design.model_validate(found)


async def problem_with(compiler: Compiler, preamble: str, order: list[Kind]) -> str | None:
    """None when the template follows the rules and the sample resume compiles in it."""
    rule = render.preamble_problem(preamble)
    if rule:
        return rule
    result = await compiler.compile(render.render(preamble, render.SAMPLE, order))
    if result.ok:
        return None
    return json.dumps(result.errors)[:2000]


async def look_at(provider: Provider, look: Look) -> design.Design:
    prompt = "Describe the look of the resume in the picture."
    if look.layout:
        prompt += f" Its lines and shapes:\n{user_data(look.layout)}"
    problem = ""
    for _ in range(ATTEMPTS):
        try:
            return _read(
                await provider.complete(SYSTEM, prompt + problem, look.image_url), look.layout
            )
        except AIBadOutput as error:
            problem = f"\n\nYour last reply could not be used ({error}). Reply with JSON only."
    raise AIBadOutput(problem)


def _letters(text: str) -> str:
    return re.sub(r"[\W_]+", "", text).casefold()


async def _prints_everything(compiler: Compiler, preamble: str, order: list[Kind]) -> bool:
    """Whether the sample resume still fits on one page with all of its words."""
    if render.preamble_problem(preamble):
        return False
    result = await compiler.compile(render.render(preamble, render.SAMPLE, order))
    if not result.ok or result.pdf is None:
        return False
    pages = await pdf_pages(result.pdf)
    found = _letters(pages[0])
    return len(pages) == 1 and all(_letters(word) in found for word in render.sample_words())


async def refine(provider: Provider, compiler: Compiler, preamble: str, seen: design.Design) -> str:
    """Lets the AI add what the design values cannot say. Keeps the draft unless all is well."""
    if not seen.extras:
        return preamble
    notes = "\n".join(f"- {note}" for note in seen.extras)
    prompt = f"Notes:\n{user_data(notes)}\n\nPreamble:\n```latex\n{preamble}```"
    try:
        better = read_latex(await provider.complete(STYLE, prompt))
    except (AIBadOutput, AIUnavailable):
        return preamble
    better = better.split(r"\begin{document}")[0].rstrip() + "\n"
    if r"\tikz" in better and "{tikz}" not in better:  # often forgotten
        better = better.replace(
            r"\usepackage{xcolor}", "\\usepackage{xcolor}\n\\usepackage{tikz}", 1
        )
    same_columns = design.in_sidebar(better) == design.in_sidebar(preamble)
    underlined = better.count(r"\underline") > preamble.count(r"\underline")  # cannot wrap
    headings = HEADINGS.findall(better) == HEADINGS.findall(preamble)
    if len(better) > 60_000 or not same_columns or underlined or not headings:
        return preamble
    works = await _prints_everything(compiler, better, seen.section_order)
    return better if works else preamble


async def rebuild(provider: Provider, compiler: Compiler, look: Look) -> tuple[str, list[Kind]]:
    try:
        seen = await look_at(provider, look)
    except AIUnavailable as error:
        if not look.layout:
            raise AppError(
                503,
                "ai_cannot_see",
                "The AI cannot read pictures right now. Upload a PDF with selectable text, "
                "or start from a ready template.",
                retry_after=300,
            ) from error
        # The AI could not take the picture. The exact list alone is enough for most designs.
        seen = await look_at(provider, Look(layout=look.layout))
    preamble = design.preamble(seen)
    if await problem_with(compiler, preamble, seen.section_order) is None:
        return await refine(provider, compiler, preamble, seen), seen.section_order
    raise AppError(
        422,
        "import_failed",
        "We could not rebuild that layout. Start from the closest template instead.",
        details={"closest_template": seen.closest},
    )
