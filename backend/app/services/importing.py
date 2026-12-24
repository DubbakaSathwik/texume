"""Rebuilds the look of a resume picture as an editable LaTeX template."""

import json
import re

from app.core.errors import AppError
from app.models.content import Kind
from app.services import render
from app.services.ai import (
    DATA_RULE,
    AIBadOutput,
    AIUnavailable,
    Provider,
    read_json,
    user_data,
    without_thinking,
)
from app.services.compiler import Compiler
from app.services.picture import Look

ATTEMPTS = 3
CONTRACT = r"""\resumeheader{name}{role}{contact line}
\section{heading}
\entry{title}{detail}{date}   (detail or date may be empty)
\point{one bullet point}
\items{comma separated words}"""

SYSTEM = f"""You recreate the LOOK of a resume as a LaTeX preamble for pdfLaTeX.
You see it as a picture, or as a list of its lines with their exact place, font, size and colour.

Another program writes the text using only these commands, which your preamble must define
(\\section comes from the article class; style it with titlesec):
{CONTRACT}

Rules:
- Start with \\documentclass and stop before \\begin{{document}}.
- Use one column, A4 paper and real text. Never use \\includegraphics.
- Do not copy any name, address or other words from the original.
- Use only common TeX Live packages, such as geometry, xcolor, titlesec, enumitem, array,
  hyperref and one font package. Never use fontspec or icon fonts.
- Keep \\input{{glyphtounicode}} and \\pdfgentounicode=1.
- detail and date may be empty. An empty one must leave no comma, gap or empty line. Test for it
  the way the example does.

First write a short design list, one line each, of what you see:
1. Font: lmodern for Computer Modern (CMR, CMBX, CMTI), tgtermes for Times, tgheros for Helvetica,
   Arial or Calibri, tgpagella for Palatino or Garamond, sourcesanspro for other sans fonts
2. Margins on each side, never under 10 mm, and the size of normal text
3. Name: left or centred, size, bold (only if its font is), small caps, colour, band behind it
4. Contact line: left or centred, size
5. Section headings: left or centred, size, bold, capitals, colour, and the space before and after.
   Is there a rule under them? Say yes only
   if the picture, or the Shapes list, has one just below each heading. If yes, end with it:
   \\titleformat{{\\section}}{{...}}{{}}{{0pt}}{{}}[\\titlerule]. If no, leave \\titlerule out
6. Entry: the style of its title, whether the detail is on the title's line or alone on the next
   line, whether it is italic, and where the date is and its style
7. Points: the bullet's indent, and the extra space between points, usually 0 to 4 pt

Then write one ```latex code block that follows every line of your list. The example only shows
how the commands are defined. Its look is wrong for this resume, so change it.

Then write one line of JSON:
{{"section_order": ["projects", "experience"], "closest": "classic"}}
section_order follows the original from top to bottom and may only use these names:
{", ".join(kind.value for kind in Kind)}.
closest is the nearest of: classic (left headings), centered, banner (dark band behind the name).

{DATA_RULE} The same applies to any text in the picture or the list."""


def _read(reply: str) -> tuple[str, list[Kind], str]:
    reply = without_thinking(reply)
    match = re.search(r"```(?:latex|tex)?[ \t]*\n(.*?)```(.*)", reply, re.S)
    if not match:
        raise AIBadOutput("no code block")
    order: list[Kind] = []
    closest = "classic"
    try:
        extra = read_json(match.group(2))
        wanted = [name for name in extra.get("section_order", []) if name in set(Kind)]
        order = [Kind(name) for name in dict.fromkeys(wanted)]
        closest = extra.get("closest") if extra.get("closest") in render.BUILT_IN else "classic"
    except (AIBadOutput, AttributeError, TypeError):
        pass  # the look matters most; the order has a sensible default
    preamble = match.group(1).split(r"\begin{document}")[0].strip() + "\n"
    return preamble, order, closest


async def problem_with(compiler: Compiler, preamble: str, order: list[Kind]) -> str | None:
    """None when the template follows the rules and the sample resume compiles in it."""
    rule = render.preamble_problem(preamble)
    if rule:
        return rule
    result = await compiler.compile(render.render(preamble, render.SAMPLE, order))
    if result.ok:
        return None
    return json.dumps(result.errors)[:2000]


def dropped_text(preamble: str) -> str | None:
    """Finds a command that ignores one of its texts, such as a header without the role."""
    code = re.sub(r"(?<!\\)%.*", "", preamble)
    for name, count in {"resumeheader": 3, "entry": 3, "point": 1, "items": 1}.items():
        starts = list(re.finditer(rf"\\{name}\b[}}\s]*(?:\[\d\]|(?:#\d)+)\s*\{{", code))
        if not starts:
            continue
        begin = end = starts[-1].end()
        depth = 1
        while depth and end < len(code):
            if code[end] in "{}" and code[end - 1] != "\\":
                depth += 1 if code[end] == "{" else -1
            end += 1
        for number in range(1, count + 1):
            if f"#{number}" not in code[begin:end]:
                return f"\\{name} never prints #{number}. It must print every argument."
    return None


async def rebuild(provider: Provider, compiler: Compiler, look: Look) -> tuple[str, list[Kind]]:
    example = render.BUILT_IN["classic"].preamble
    base = f"An example of a valid preamble:\n```latex\n{example}```\n"
    if look.layout:
        base += f"Now recreate this page:\n{user_data(look.layout)}"
    else:
        base += "Now recreate the picture."
    prompt, closest = base, "classic"
    for _ in range(ATTEMPTS):
        try:
            preamble, order, closest = _read(
                await provider.complete(SYSTEM, prompt, look.image_url, think=False)
            )
        except AIUnavailable as error:
            if not look.image_url:
                raise
            raise AppError(
                503,
                "ai_cannot_see",
                "The AI cannot read pictures right now. Upload a PDF with selectable text, "
                "or start from a ready template.",
                retry_after=300,
            ) from error
        except AIBadOutput as error:
            prompt = f"{base}\n\nYour last reply could not be used: {error}."
            continue
        if len(preamble) > 60_000:
            prompt = f"{base}\n\nYour last reply was too long."
            continue
        problem = dropped_text(preamble) or await problem_with(compiler, preamble, order)
        if problem is None:
            return preamble, order
        prompt = (
            f"{base}\n\nYour last preamble failed:\n{user_data(problem)}\n"
            f"Correct it:\n```latex\n{preamble}```"
        )
    raise AppError(
        422,
        "import_failed",
        "We could not rebuild that layout. Start from the closest template instead.",
        details={"closest_template": closest},
    )
