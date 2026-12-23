"""Makes any user text safe to place inside LaTeX."""

import re
import unicodedata
from urllib.parse import quote, urlsplit

_ESCAPES = {
    "\\": r"\textbackslash{}",
    "{": r"\{",
    "}": r"\}",
    "$": r"\$",
    "&": r"\&",
    "#": r"\#",
    "%": r"\%",
    "_": r"\_",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
    "<": r"\textless{}",
    ">": r"\textgreater{}",
}
_REPLACE = {
    "₹": "Rs. ",
    "…": "...",
    "→": "->",
    "⇒": "=>",
    "←": "<-",
    "−": "-",
    "‐": "-",
    "‑": "-",
    "‒": "–",
    "―": "—",
    "≥": ">=",
    "≤": "<=",
    "≈": "~",
    "●": "•",
    "▪": "•",
    "■": "•",
    "✓": "",
    "✔": "",
    "\u00ad": "",
    "\u200b": "",
    "\u200c": "",
    "\u200d": "",
    "\ufeff": "",
    "\ufe0f": "",
    "\u2028": " ",
    "\u2029": " ",
}
# Characters beyond Latin-1 that the templates' font is known to have (tested one by one).
_EXTRA = set(
    "ĂăĄąĆćČčĎďĐđĘęĚěĞğİıĹĺĽľŁłŃńŇňŐőŒœŔŕŘřŚśŞşŠšŤťŢţŮůŰűŸŹźŻżŽžȘșȚț"
    "ĀāĒēĪīŌōŪūĢģĶķĻļŅņĊċĖėĠġĮįŲųĈĉĜĝĤĥĴĵŜŝŴŵŶŷŐőŊŋẞ–—‘’‚“”„†‡•‰‹›€™"
)


def clean(text: str) -> tuple[str, set[str]]:
    """Returns text the font can print, and the characters that had to be removed."""
    text = unicodedata.normalize("NFC", text)
    for old, new in _REPLACE.items():
        text = text.replace(old, new)
    kept: list[str] = []
    removed: set[str] = set()
    for char in text:
        code = ord(char)
        if char.isspace():
            kept.append(" ")
        elif 0x20 <= code < 0x7F or 0xA1 <= code <= 0xFF or char in _EXTRA:
            kept.append(char)
        elif code >= 0xA0:
            removed.add(char)
    return " ".join("".join(kept).split()), removed


def escape(text: str) -> str:
    out = "".join(_ESCAPES.get(char, char) for char in clean(text)[0])
    # Stop the font joining these pairs into dashes, quotes or other marks.
    for pair in ("--", "``", "''", ",,", "!`", "?`"):
        while pair in out:
            out = out.replace(pair, pair[0] + "{}" + pair[1])
    return out


def safe_url(url: str) -> str | None:
    """A web address ready for \\href, or None when it is not a normal http(s) address."""
    url = url.strip()
    if not re.match(r"^[a-z][a-z0-9+.-]*:", url, re.I):
        url = "https://" + url
    try:
        parts = urlsplit(url)
        host = parts.hostname
    except ValueError:
        return None
    if parts.scheme.lower() not in ("http", "https") or not host or "." not in host:
        return None
    encoded = quote(url, safe=":/?#@!&=+,;%-._()*").replace("~", "%7E")
    for char in "%#&_":
        encoded = encoded.replace(char, "\\" + char)
    return encoded


def short_url(url: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", url.strip(), flags=re.I).rstrip("/")
