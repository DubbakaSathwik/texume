"""The LaTeX made from what the AI saw: any answer must give a template that works."""

import asyncio
import itertools
import random

import pytest
from conftest import make_settings

from app.models.content import Kind
from app.services import design, render
from app.services.compiler import Compiler
from app.services.importing import _letters, _prints_everything
from app.services.picture import pdf_pages

SIDES = {"side": ["left", "right"], "color": ["FFFFFF", "BFBFBF", "1F3A5F"]}


def compiled(tex):
    async def run():
        compiler = Compiler(make_settings())
        try:
            result = await compiler.compile(tex)
            return result, await pdf_pages(result.pdf) if result.pdf else []
        finally:
            await compiler.close()

    return asyncio.run(run())


def any_design(seed):
    """Unusual but valid answers, the same ones on every run."""
    pick = random.Random(seed)
    text = {
        "bold": pick.random() < 0.5,
        "italic": pick.random() < 0.3,
        "capitals": pick.random() < 0.4,
        "small_caps": pick.random() < 0.4,
        "color": pick.choice(["000000", "FFFFFF", "DC3522"]),
    }
    sidebar = {
        "side": pick.choice(SIDES["side"]),
        "color": pick.choice(SIDES["color"]),
        "width_percent": pick.randint(10, 60),
        "sections": pick.sample([k.value for k in Kind], 3),
        "contact": pick.random() < 0.5,
        "name": pick.random() < 0.5,
    }
    return {
        "font": pick.choice(list(design.FONTS)),
        "text_pt": pick.choice([8, 10, 12]),
        "header_align": pick.choice(["left", "center", "right"]),
        "name": {**text, "size_pt": pick.randint(10, 60)},
        "role": text,
        "headings": {**text, "line": pick.choice(["none", "below", "above"])},
        "entries": {
            "title": text,
            "detail_place": pick.choice(["same_line", "next_line"]),
            "date_place": pick.choice(["right", "next_line"]),
        },
        "skills": pick.choice(["commas", "tags", "lines"]),
        "band": {"color": "333333", "height_mm": 20} if seed % 2 else None,
        "sidebar": sidebar if seed % 3 else None,
    }


@pytest.mark.parametrize("seed", range(18))
def test_every_design_compiles_and_prints_every_word(seed):
    preamble = design.preamble(design.Design.model_validate(any_design(seed)))
    assert render.preamble_problem(preamble) is None
    result, pages = compiled(render.render(preamble, render.SAMPLE))
    assert result.ok, result.errors
    assert len(pages) == 1
    found = _letters(pages[0])
    assert [w for w in render.sample_words() if _letters(w) not in found] == []


@pytest.mark.parametrize(("side", "color"), itertools.product(*SIDES.values()))
def test_a_long_resume_in_two_columns_loses_nothing(side, color):
    content = render.SAMPLE.model_copy(deep=True)
    entry = content.sections[1].entries[0]
    content.sections[1].entries = [
        entry.model_copy(update={"title": f"Job number {n}"}) for n in range(40)
    ]
    look = {"sidebar": {"side": side, "color": color, "sections": ["tech_stack"]}}
    preamble = design.preamble(design.Design.model_validate(look))
    result, pages = compiled(render.render(preamble, content))
    assert result.ok, result.errors
    assert len(pages) > 1
    words = " ".join(pages)
    assert all(f"Job number {n}" in words for n in range(40))
    assert "MongoDB" in pages[0]


def test_values_that_make_no_sense_fall_back_to_defaults():
    seen = design.Design.model_validate(
        {
            "font": "Comic Sans",
            "text_pt": "big",
            "name": {"size_pt": 900, "color": "red", "bold": False},
            "headings": "large",
            "band": {"color": "url(x)"},
            "sidebar": {"width_percent": 5, "sections": ["skills", "tech_stack", 7]},
            "extras": ["a" * 900, "", None],
        }
    )
    assert (seen.font, seen.text_pt, seen.name.size_pt) == ("times", 10, 40)
    assert seen.name.color == "000000"
    assert seen.name.bold is False
    assert seen.headings == design.Headings()
    assert seen.band is None
    assert seen.sidebar is not None
    assert seen.sidebar.width_percent == 24
    assert seen.sidebar.sections == [Kind.tech_stack]
    assert len(seen.extras[0]) == 200


def test_text_can_be_read_on_its_background():
    assert design._readable("DC3522", "FFFFFF") == "DC3522"
    assert design._readable("333333", "1F3A5F") == "FFFFFF"
    assert design._readable("FFFFFF", "EEEEEE") == "000000"


def test_built_in_templates_have_one_column():
    for look in render.BUILT_IN.values():
        assert design.in_sidebar(look.preamble) is None


def test_the_check_notices_missing_words():
    async def run(preamble):
        compiler = Compiler(make_settings())
        try:
            return await _prints_everything(compiler, preamble, [])
        finally:
            await compiler.close()

    good = design.preamble(design.Design())
    assert asyncio.run(run(good))
    assert not asyncio.run(run(good + "\\renewcommand{\\entry}[3]{\\par #1 #2\\par}\n"))
