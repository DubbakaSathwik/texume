"""Checks AI output against the user's own words, without using AI."""

import re
import unicodedata

from app.models.content import POINT_KINDS, Flag, Kind, SectionContent

_MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
_FULL_MONTHS = (
    "january february march april may june july august september october november december".split()
)
_STOP = set(
    "a an and are as at be by for from has have i in into is it its my of on or our present that "
    "the their this to was were with current ongoing till until now".split()
)
_WORD = re.compile(r"[^\W_][\w+#]*(?:[.'’][^\W_][\w+#]*)*")


def _normal(word: str) -> str:
    word = unicodedata.normalize("NFKC", word).casefold().replace("’", "'")
    if word in _FULL_MONTHS:
        return _MONTHS[_FULL_MONTHS.index(word)]
    if word == "sept":
        return "sep"
    return word.removesuffix("'s")


def _words(text: str) -> list[str]:
    text = re.sub(r"(?<=\d),(?=\d)", "", unicodedata.normalize("NFKC", text))
    return _WORD.findall(text)


def words(text: str) -> list[str]:
    """The words of a text in one common form, for comparing."""
    return [_normal(word) for word in _words(text)]


def _source_words(text: str) -> set[str]:
    known: set[str] = set()
    for word in _words(text):
        known.add(_normal(word))
        known.update(_normal(part) for part in re.split(r"[.'’_]", word) if part)
    return known


def _is_known(word: str, known: set[str]) -> bool:
    if _normal(word) in known:
        return True
    parts = [p for p in re.split(r"[.'’_]", word) if p]
    # "Node.js" may be written "Node js", but "3.5" is not the same as "3" and "5".
    return len(parts) > 1 and not word[0].isdigit() and all(_normal(p) in known for p in parts)


def _looks_like_fact(word: str, starts_sentence: bool) -> bool:
    if any(c.isdigit() or c in "+#" for c in word) or any(c.isupper() for c in word[1:]):
        return True
    return word[0].isupper() and not starts_sentence


def unknown_values(text: str, source: str, every_word: bool) -> list[str]:
    known = _source_words(source)
    found: list[str] = []
    for sentence in re.split(r"(?<=[.!?:])\s+", text):
        for index, word in enumerate(_words(sentence)):
            if _normal(word) in _STOP or _is_known(word, known) or word in found:
                continue
            if every_word or _looks_like_fact(word, index == 0):
                found.append(word)
    return found


def check_section(section: SectionContent, source: str) -> list[Flag]:
    """Names, dates and skills must match word for word. Points are checked for facts only."""
    flags: list[Flag] = []

    def look(text: str, every_word: bool) -> None:
        values = unknown_values(text, source, every_word)
        if values:
            flags.append(
                Flag(kind="not_in_your_text", section=section.kind, text=text, values=values)
            )

    for entry in section.entries:
        for text in (entry.title, entry.subtitle, entry.date, entry.link):
            look(text, every_word=True)
        for point in entry.points:
            look(point, every_word=False)
    for item in section.items:
        look(item, every_word=section.kind not in {Kind.objective, *POINT_KINDS})
    return flags


def not_placed(source: str, output: str) -> list[str]:
    """Pasted lines whose words mostly do not appear anywhere in the result."""
    known = _source_words(output)
    lost: list[str] = []
    rows = (" ".join(row.split()) for row in source.splitlines())
    for line in (part for row in rows for part in re.split(r"(?<=[a-z0-9)][.!?]) (?=[A-Z])", row)):
        words = [w for w in _words(line) if len(w) > 2 and _normal(w) not in _STOP]
        if not words:
            continue
        kept = sum(_is_known(word, known) for word in words)
        if kept < len(words) / 2:
            lost.append(line.strip()[:300])
    return lost[:30]
