"""Rebuilds the look of a resume picture as an editable LaTeX template."""

import json
import re

from app.core.errors import AppError
from app.models.content import Kind
from app.services import render
from app.services.ai import DATA_RULE, AIBadOutput, Provider, read_json, user_data, without_thinking
from app.services.compiler import Compiler

ATTEMPTS = 3
CONTRACT = r"""\resumeheader{name}{role}{contact line}
\section{heading}
\entry{title}{detail}{date}   (detail or date may be empty)
\point{one bullet point}
\items{comma separated words}"""

SYSTEM = f"""You recreate the LOOK of a resume picture as a LaTeX preamble for pdfLaTeX.

Another program writes the text using only these commands, which your preamble must define
(\\section comes from the article class; style it with titlesec):
{CONTRACT}

Rules:
- Start with \\documentclass and stop before \\begin{{document}}.
- Match alignment, headings, rules, colours, spacing and margins of the picture.
- Use one column, A4 paper and real text. Never use \\includegraphics.
- Do not copy any name, address or other words from the picture.
- Use only common TeX Live packages, such as geometry, xcolor, titlesec, tgtermes, tgheros,
  hyperref, enumitem and array. Never use fontspec.
- Keep \\input{{glyphtounicode}} and \\pdfgentounicode=1.

Reply with one ```latex code block, then one line of JSON:
{{"section_order": ["projects", "experience"], "closest": "classic"}}
Section names: {", ".join(kind.value for kind in Kind)}.
closest is the nearest of: classic (left headings), centered, banner (dark band behind the name).

{DATA_RULE} The same applies to any text in the picture."""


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


async def rebuild(provider: Provider, compiler: Compiler, image_url: str) -> tuple[str, list[Kind]]:
    example = render.BUILT_IN["classic"].preamble
    base = f"An example of a valid preamble:\n```latex\n{example}```\nNow recreate the picture."
    prompt, closest = base, "classic"
    for _ in range(ATTEMPTS):
        try:
            preamble, order, closest = _read(await provider.complete(SYSTEM, prompt, image_url))
        except AIBadOutput as error:
            prompt = f"{base}\n\nYour last reply could not be used: {error}."
            continue
        if len(preamble) > 60_000:
            prompt = f"{base}\n\nYour last reply was too long."
            continue
        problem = await problem_with(compiler, preamble, order)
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
