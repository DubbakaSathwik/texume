"""A resume's look as plain values, and the LaTeX for it.

The AI only describes what it sees. The LaTeX is ours, so an imported template always works.
"""

import re
from typing import Annotated, Any, Literal, Self

from pydantic import (
    BaseModel,
    BeforeValidator,
    ModelWrapValidatorHandler,
    ValidationError,
    model_validator,
)

from app.models.content import Kind

MARK = "% Sections in the sidebar: "
FONTS = {
    "computer_modern": r"\usepackage{lmodern}",
    "times": r"\usepackage{tgtermes}",
    "palatino": r"\usepackage{tgpagella}",
    "bookman": r"\usepackage{tgbonum}",
    "charter": r"\usepackage{charter}",
    "helvetica": "\\usepackage{tgheros}\n\\renewcommand{\\familydefault}{\\sfdefault}",
    "avant_garde": "\\usepackage{tgadventor}\n\\renewcommand{\\familydefault}{\\sfdefault}",
}


def _between(low: float, high: float) -> Any:
    """Keeps a number within what looks sensible on a page."""

    def clamp(value: Any) -> Any:
        return min(max(value, low), high) if isinstance(value, int | float) else value

    return BeforeValidator(clamp)


def _colour(value: Any) -> str:
    found = re.fullmatch(r"\s*#?([0-9a-fA-F]{6})\s*", value) if isinstance(value, str) else None
    if not found:
        raise ValueError("not a colour")
    return found.group(1).upper()


def _kinds(value: Any) -> list[str]:
    names = [name for name in value if isinstance(name, str)] if isinstance(value, list) else []
    return list(dict.fromkeys(name for name in names if name in set(Kind)))


def _notes(value: Any) -> list[str]:
    found = [str(note)[:200] for note in value] if isinstance(value, list) else []
    return [note for note in found if note.strip()][:5]


Colour = Annotated[str, BeforeValidator(_colour)]
Kinds = Annotated[list[Kind], BeforeValidator(_kinds)]
Align = Literal["left", "center", "right"]


class Part(BaseModel):
    """A value that makes no sense is left out, so its default is used instead."""

    @model_validator(mode="wrap")
    @classmethod
    def forgive(cls, data: Any, handler: ModelWrapValidatorHandler[Self]) -> Self:
        try:
            return handler(data)
        except ValidationError as error:
            if not isinstance(data, dict):
                raise
            wrong = {problem["loc"][0] for problem in error.errors() if problem["loc"]}
            return handler({key: value for key, value in data.items() if key not in wrong})


class Text(Part):
    size_pt: Annotated[float, _between(7, 40)] | None = None
    bold: bool = False
    italic: bool = False
    capitals: bool = False
    small_caps: bool = False
    color: Colour = "000000"


class Name(Text):
    size_pt: Annotated[float, _between(14, 40)] = 22
    bold: bool = True


class Headings(Text):
    size_pt: Annotated[float, _between(9, 20)] = 12
    bold: bool = True
    align: Align = "left"
    line: Literal["none", "below", "above"] = "none"
    line_color: Colour = "000000"
    space_before_pt: Annotated[float, _between(4, 24)] = 12
    space_after_pt: Annotated[float, _between(1, 12)] = 4


class Entries(Part):
    title: Text = Text(bold=True)
    detail: Text = Text()
    detail_place: Literal["same_line", "next_line"] = "same_line"
    date: Text = Text()
    date_place: Literal["right", "next_line"] = "right"


class Points(Part):
    indent_mm: Annotated[float, _between(0, 12)] = 0
    gap_pt: Annotated[float, _between(0, 6)] = 0


class Margins(Part):
    left: Annotated[float, _between(9, 30)] = 18
    right: Annotated[float, _between(9, 30)] = 18
    top: Annotated[float, _between(9, 30)] = 18
    bottom: Annotated[float, _between(9, 30)] = 15


class Band(Part):
    color: Colour
    height_mm: Annotated[float, _between(15, 90)] = 30


class Sidebar(Part):
    side: Literal["left", "right"] = "left"
    color: Colour = "FFFFFF"
    width_percent: Annotated[float, _between(24, 45)] = 35
    sections: Kinds = []
    contact: bool = False
    name: bool = False


class Design(Part):
    font: Literal[
        "computer_modern", "times", "palatino", "bookman", "charter", "helvetica", "avant_garde"
    ] = "times"
    text_pt: Annotated[float, _between(8, 12)] = 10
    text_color: Colour = "000000"
    margins_mm: Margins = Margins()
    header_align: Align = "left"
    name: Name = Name()
    role: Text = Text()
    headings: Headings = Headings()
    entries: Entries = Entries()
    points: Points = Points()
    skills: Literal["commas", "tags", "lines"] = "commas"
    band: Band | None = None
    sidebar: Sidebar | None = None
    section_order: Kinds = []
    extras: Annotated[list[str], BeforeValidator(_notes)] = []

    @property
    def closest(self) -> str:
        """The ready-made template that is most like it."""
        if self.band:
            return "banner"
        return "centered" if self.header_align == "center" else "classic"


def _light(colour: str) -> float:
    parts = [int(colour[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    red, green, blue = (p / 12.92 if p <= 0.04 else ((p + 0.055) / 1.055) ** 2.4 for p in parts)
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def _readable(colour: str, paper: str) -> str:
    """The colour itself, or black or white when it could not be read on this paper."""
    dark, light = sorted((_light(colour), _light(paper)))
    if (light + 0.05) / (dark + 0.05) >= 2.4:
        return colour
    return "FFFFFF" if _light(paper) < 0.3 else "000000"


def _style(text: Text, colour: str = "") -> str:
    parts = [rf"\color{{{colour}}}"] if colour else []
    if text.size_pt:
        parts.append(rf"\fontsize{{{text.size_pt:g}}}{{{text.size_pt * 1.2:.1f}}}\selectfont")
    parts += [r"\bfseries"] if text.bold else []
    parts += [r"\itshape"] if text.italic else []
    parts += [r"\scshape"] if text.small_caps and not text.capitals else []
    return "".join(parts)


def _words(text: Text, argument: str) -> str:
    return rf"\MakeUppercase{{{argument}}}" if text.capitals else argument


ALIGN = {"left": r"\raggedright", "center": r"\centering", "right": r"\raggedleft"}


def _colours(design: Design, prefix: str, paper: str) -> str:
    """Every colour under a fixed name, made readable on the paper it is printed on."""
    entries = design.entries
    wanted = {
        "text": design.text_color,
        "heading": design.headings.color,
        "headingline": design.headings.line_color,
        "title": entries.title.color,
        "detail": entries.detail.color,
        "date": entries.date.color,
        "name": design.name.color,
        "role": design.role.color,
    }
    return "\n".join(
        rf"\definecolor{{{prefix}{name}}}{{HTML}}{{{_readable(colour, paper)}}}"
        for name, colour in wanted.items()
    )


def _use(prefix: str, *names: str) -> str:
    return "".join(rf"\colorlet{{{name}}}{{{prefix}{name}}}" for name in names)


BODY = ("text", "heading", "headingline", "title", "detail", "date")
HEAD = ("name", "role")


def _basics(d: Design) -> str:
    m = d.margins_mm
    return rf"""\documentclass[10pt,a4paper]{{article}}
\usepackage[T1]{{fontenc}}
\usepackage[utf8]{{inputenc}}
\usepackage{{textcomp}}
{FONTS[d.font]}
\usepackage[left={m.left:g}mm,right={m.right:g}mm,top={m.top:g}mm,bottom={m.bottom:g}mm]{{geometry}}
\usepackage{{xcolor}}
\usepackage{{titlesec}}
\usepackage{{etoolbox}}
\usepackage[hidelinks]{{hyperref}}
% Keeps the text readable for ATS software
\input{{glyphtounicode}}
\pdfgentounicode=1
\pagestyle{{empty}}
\setlength{{\parindent}}{{0pt}}
\raggedbottom
\AtBeginDocument{{\fontsize{{{d.text_pt:g}}}{{{d.text_pt * 1.2:.1f}}}\selectfont\color{{text}}}}

% Colours
{_colours(d, "", "FFFFFF")}
"""


def _headings(d: Design) -> str:
    h = d.headings
    line = r"{\color{headingline}\hrule height 0.5pt}"
    code = _style(h, "heading") + ALIGN[h.align]
    if h.line == "above":
        code = rf"{line}\vspace{{4pt}}" + code
    capitals = r"\MakeUppercase" if h.capitals else ""
    after = rf"[\vspace{{1pt}}{line}]" if h.line == "below" else ""
    return rf"""
% Section headings
\titleformat{{\section}}{{{code}}}{{}}{{0pt}}{{{capitals}}}{after}
\titlespacing*{{\section}}{{0pt}}{{{h.space_before_pt:g}pt}}{{{h.space_after_pt:g}pt}}
"""


def _header(d: Design) -> str:
    align = ALIGN[d.header_align]
    return rf"""
% The name, the role and the contact details
\newcommand{{\nameandrole}}[2]{{{{{align}{_style(d.name, "name")}{_words(d.name, "#1")}\par}}%
  \ifblank{{#2}}{{}}{{\vspace{{3pt}}%
    {{{align}{_style(d.role, "role")}{_words(d.role, "#2")}\par}}}}}}
\newcommand{{\contactline}}[1]{{\vspace{{3pt}}{{{align}\color{{role}}#1\par}}}}

% \resumeheader{{name}}{{role}}{{contact}}
\newcommand{{\resumeheader}}[3]{{\nameandrole{{#1}}{{#2}}\contactline{{#3}}}}
"""


def _content(d: Design) -> str:
    e, p = d.entries, d.points
    title = rf"{{{_style(e.title, 'title')}{_words(e.title, '#1')}}}"
    detail = rf"{{{_style(e.detail, 'detail')}{_words(e.detail, '#2')}}}"
    date = rf"{{{_style(e.date, 'date')}{_words(e.date, '#3')}}}"
    same = rf"\ifblank{{#2}}{{}}{{, {detail}}}" if e.detail_place == "same_line" else ""
    below = "" if same else rf"\ifblank{{#2}}{{}}{{{detail}\par\nopagebreak}}"
    right = rf"\ifblank{{#3}}{{}}{{\hfill\mbox{{{date}}}}}" if e.date_place == "right" else ""
    under = "" if right else rf"\ifblank{{#3}}{{}}{{{date}\par\nopagebreak}}"
    if d.skills == "tags":
        items = r"""\newcommand{\skilltag}[1]{\mbox{\setlength{\fboxsep}{3pt}%
  \fcolorbox{headingline}{white}{\strut\color{black}#1}}\hspace{4pt plus 2pt} \ignorespaces}
\newcommand{\items}[1]{{\raggedright\lineskip=4pt\lineskiplimit=4pt
  \renewcommand*{\do}[1]{\skilltag{##1}}\docsvlist{#1}\par}}"""
    elif d.skills == "lines":
        items = r"""\newcommand{\items}[1]{{\raggedright
  \renewcommand*{\do}[1]{##1\par}\docsvlist{#1}}}"""
    else:
        items = r"\newcommand{\items}[1]{{\raggedright#1\par}}"
    return rf"""
% \entry{{title}}{{detail}}{{date}}
\newcommand{{\entry}}[3]{{\par\addvspace{{5pt}}{title}{same}{right}\par\nopagebreak
  {below}{under}}}
\newcommand{{\point}}[1]{{{{\leftskip={p.indent_mm:g}mm\rightskip=0pt plus 2em
  \hangindent=1.2em\hangafter=1\leavevmode\makebox[1.2em][l]{{\textbullet}}#1\par}}%
  \vspace{{{p.gap_pt:g}pt}}}}
{items}
"""


def _band(band: Band, d: Design) -> str:
    return rf"""
% The band behind the name, across the whole page. It grows when the text needs more room.
\definecolor{{bandcolor}}{{HTML}}{{{band.color}}}
{_colours(d, "band", band.color)}
\newlength{{\bandheight}}\setlength{{\bandheight}}{{{band.height_mm:g}mm}}
\newlength{{\bandneeds}}\newsavebox{{\bandtext}}
\AtBeginDocument{{\AddToShipoutPictureBG*{{\AtPageUpperLeft{{%
  \raisebox{{-\bandheight}}{{\color{{bandcolor}}\rule{{\paperwidth}}{{\bandheight}}}}}}}}}}
\newcommand{{\abovetext}}{{\dimexpr1in+\topmargin+\headheight+\headsep\relax}}
\let\plainheader\resumeheader
\renewcommand{{\resumeheader}}[3]{{%
  \sbox{{\bandtext}}{{\begin{{minipage}}[t]{{\textwidth}}{_use("band", *HEAD)}%
    \plainheader{{#1}}{{#2}}{{#3}}\end{{minipage}}}}%
  \setlength{{\bandneeds}}{{\dimexpr\ht\bandtext+\dp\bandtext+\abovetext+5mm\relax}}%
  \ifdim\bandneeds>\bandheight \global\bandheight=\bandneeds\fi
  \noindent\begin{{minipage}}[t][\dimexpr\bandheight-\abovetext\relax][t]{{\textwidth}}%
  \vspace{{0pt}}\usebox{{\bandtext}}\end{{minipage}}\par\vspace{{4mm}}}}
"""


def _sidebar(sidebar: Sidebar, d: Design) -> str:
    share = sidebar.width_percent / 100
    left = sidebar.side == "left"
    first = share if left else 1 - share
    move = "" if left else rf"\hspace*{{{first:.3f}\paperwidth}}"
    # Without a band, a name across the page would run over the sidebar's edge.
    with_name = sidebar.name and not d.band
    name_in_main = not with_name and not d.band and sidebar.color != "FFFFFF"
    contact = sidebar.contact or with_name
    saved = r"\nameandrole{\savedname}{\savedrole}\par"
    contact_in_main = "" if contact else r"\contactline{\savedcontact}"
    header = ""
    if not with_name and not name_in_main:
        header = r"\nameandrole{#1}{#2}" + ("" if contact else r"\contactline{#3}")
    in_side = (saved if with_name else "") + (r"\sidecontact" if contact else "")
    in_main = saved + contact_in_main if name_in_main else ""
    return rf"""
{MARK}{", ".join(kind.value for kind in sidebar.sections)}
\definecolor{{sidebarcolor}}{{HTML}}{{{sidebar.color}}}
{_colours(d, "side", sidebar.color)}
\AtBeginDocument{{\AddToShipoutPictureBG{{\AtPageLowerLeft{{{move}%
  \color{{sidebarcolor}}\rule{{{share:.3f}\paperwidth}}{{\paperheight}}}}}}}}
\renewcommand{{\resumeheader}}[3]{{\gdef\savedname{{#1}}\gdef\savedrole{{#2}}%
  \gdef\savedcontact{{#3}}{header}}}
\newcommand{{\sidecontact}}{{\ifdefempty{{\savedcontact}}{{}}{{\section{{Contact}}%
  {{\raggedright\hyphenpenalty=10000\renewcommand{{\textbar}}{{\par\vspace{{2pt}}}}\savedcontact\par}}}}}}
\newlength{{\firstcolumn}}\setlength{{\columnsep}}{{10mm}}
\setlength{{\firstcolumn}}{{\dimexpr{first:.3f}\paperwidth-1in-\oddsidemargin-0.5\columnsep\relax}}
\newenvironment{{resumecolumns}}{{\setcolumnwidth{{\firstcolumn,\fill}}\begin{{paracol}}{{2}}}}%
  {{\end{{paracol}}}}
\newenvironment{{resumesidebar}}{{\switchcolumn[{0 if left else 1}]{_use("side", *BODY, *HEAD)}%
  \color{{text}}\raggedright {in_side}}}{{}}
\newenvironment{{resumemain}}{{\switchcolumn[{1 if left else 0}]{in_main}}}{{}}
"""


def preamble(d: Design) -> str:
    parts = [_basics(d), _headings(d), _header(d), _content(d)]
    if d.band or d.sidebar:
        parts.append("\n\\usepackage{eso-pic}\n")
    if d.sidebar:  # drawn first, so that the band covers its top
        parts += ["\\usepackage{paracol}\n", _sidebar(d.sidebar, d)]
    if d.band:
        parts.append(_band(d.band, d))
    return "".join(parts)


def in_sidebar(preamble: str) -> list[Kind] | None:
    """The sections a template keeps in its sidebar. None when it has one column."""
    found = re.search(rf"^{re.escape(MARK)}(.*)$", preamble, re.M)
    if not found:
        return None
    return [Kind(name) for name in _kinds([name.strip() for name in found.group(1).split(",")])]
