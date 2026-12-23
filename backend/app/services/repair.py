"""Repairs compile errors with AI. The words of the resume must not change."""

import json
import re
from collections import Counter

from app.services.ai import DATA_RULE, AIBadOutput, Provider, user_data, without_thinking
from app.services.compiler import Compiler, CompileResult

ATTEMPTS = 3

SYSTEM = f"""You fix LaTeX that does not compile with pdfLaTeX.

Rules:
- Make the smallest change that fixes the errors.
- Never add, remove or reword any visible text.
- Never use \\input, \\include, \\write18, \\openin or \\openout.
- Reply with the whole corrected document in one ```latex code block and nothing else.

{DATA_RULE}"""


def read_latex(reply: str) -> str:
    reply = without_thinking(reply)
    match = re.search(r"```(?:latex|tex)?[ \t]*\n(.*?)```", reply, re.S)
    text = match.group(1) if match else reply
    start = re.search(r"^[ \t]*(%.*\n)*[ \t]*\\documentclass", text, re.M)
    if not start:
        raise AIBadOutput("no LaTeX found")
    return text[start.start() :].strip() + "\n"


def visible_words(tex: str) -> Counter[str]:
    """The words a reader would see, roughly: commands, comments and markup are left out."""
    match = re.search(r"\\begin\s*\{document\}(.*)", tex, re.S)
    text = match.group(1) if match else tex
    text = re.sub(r"(?<!\\)%.*", " ", text)
    text = re.sub(r"\\(begin|end)\s*\{[^{}]*\}?", " ", text)
    text = re.sub(r"\\[a-zA-Z@]+\*?", " ", text)
    text = re.sub(r"\\(.)", r"\1", text)
    return Counter(re.findall(r"[^\W_]+", text.casefold()))


async def repair(
    provider: Provider, compiler: Compiler, tex: str
) -> tuple[str | None, CompileResult, int]:
    """Returns the working text (or None), the last compile result and the attempts used."""
    first = await compiler.compile(tex)
    if first.ok:
        return tex, first, 0
    words = visible_words(tex)
    current, result, note = tex, first, ""
    for attempt in range(1, ATTEMPTS + 1):
        problems = json.dumps(result.errors)
        prompt = f"Compiler errors: {user_data(problems)}\n{note}\nDocument:\n{user_data(current)}"
        try:
            fixed = read_latex(await provider.complete(SYSTEM, prompt))
        except AIBadOutput:
            note = "Your last reply had no complete LaTeX document."
            continue
        if len(fixed) > 100_000 or visible_words(fixed) != words:
            note = "Your last reply changed the visible words. Keep every word exactly."
            continue
        note = ""
        attempt_result = await compiler.compile(fixed)
        if attempt_result.ok:
            return fixed, attempt_result, attempt
        current, result = fixed, attempt_result
    return None, first, ATTEMPTS
