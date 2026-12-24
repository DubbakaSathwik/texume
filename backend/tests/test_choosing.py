"""Choosing, ordering and drafting sections."""

import asyncio
import contextlib
import uuid
from datetime import UTC, datetime

import pypdfium2
from bson import ObjectId
from conftest import MONGO, error, make_settings
from pdf import pdf_words
from pymongo import MongoClient

from app.models.content import Kind, ResumeContent, SectionContent
from app.repositories.base import connect
from app.services import design, render
from app.services.compiler import Compiler
from app.services.markdown import parse, to_markdown
from migrations import m0001_validators_and_indexes as first
from migrations import m0002_more_sections as second


def new_resume(person):
    return person.ok("post", "/resumes", json={"template_id": "classic"})


def test_the_choice_and_order_are_remembered(asha, ravi):
    resume = new_resume(asha)
    assert resume["plan"] is None
    plan = {
        "level": "student",
        "order": ["education", "projects", "education", "objective"],
        "chosen": ["projects"],
    }
    one = f"/resumes/{resume['id']}"
    asha.ok("put", f"{one}/sections", json=plan)
    now = asha.ok("get", one)
    assert now["plan"] == {**plan, "order": ["education", "projects", "objective"]}
    assert now["revision"] == resume["revision"]
    assert ravi.call("put", f"{one}/sections", json=plan).status_code == 404
    bad = {**plan, "order": ["salary"]}
    assert asha.call("put", f"{one}/sections", json=bad).status_code == 422


def test_filling_follows_the_chosen_order(asha, ai):
    asha.write("objective", "Backend role, where I can use Python, Go and care.")
    asha.write("projects", "### Weather Desk")
    asha.write("achievements", "- First prize, City Hack 2025\n- Rank 3 in Quiz")
    asha.write("languages", "- English\n- Telugu")
    resume = new_resume(asha)
    order = ["languages", "achievements", "objective", "projects"]
    body = {"sections": order, "revision": resume["revision"]}
    ai.will_say()  # none of these need AI
    filled = asha.ok("post", f"/resumes/{resume['id']}/fill", json=body)
    titles = ["Languages", "Achievements", "Objective", "Projects"]
    places = [filled["tex"].index(rf"\section{{{title}}}") for title in titles]
    assert places == sorted(places)
    assert r"\point{Rank 3 in Quiz}" in filled["tex"]
    assert r"{Backend role, where I can use Python, Go and care.\par}" in filled["tex"]
    text = pdf_words(asha.ok("post", f"/resumes/{resume['id']}/compile").content)
    assert "Backend role, where I can use Python, Go and care." in text


def test_an_objective_stays_a_sentence_in_every_design():
    text = "Backend role, where Python, Go and care matter."
    content = ResumeContent(
        header=render.SAMPLE.header, sections=[SectionContent(kind=Kind.objective, items=[text])]
    )
    for skills in ("commas", "tags", "lines"):
        look = {"skills": skills, "sidebar": {"sections": ["objective"]}}
        preamble = design.preamble(design.Design.model_validate(look))
        result = asyncio.run(Compiler(make_settings()).compile(render.render(preamble, content)))
        assert text in pdf_words(result.pdf)


def test_objective_text_is_kept_as_written():
    text = "One sentence.\nAnother one."
    assert to_markdown(parse(Kind.objective, text)) == text


def test_ai_suggests_sections_with_reasons(asha, ai):
    asha.write("projects", "### Weather Desk")
    asha.write("education", "### B.E.")
    resume = new_resume(asha)
    ai.will_say(
        {
            "sections": [
                {"kind": "objective", "why": "Says your goal."},
                {"kind": "projects", "why": "Your strongest part."},
                {"kind": "projects", "why": "Again."},
            ],
            "leave_out": [
                {"kind": "hobbies", "why": "Empty."},
                {"kind": "projects", "why": "Contradiction."},
            ],
            "tip": "Add dates.",
        }
    )
    body = {"level": "student"}
    found = asha.ok("post", f"/resumes/{resume['id']}/sections/suggest", json=body)
    # Education has content, so it is never dropped.
    assert [s["kind"] for s in found["sections"]] == ["objective", "projects", "education"]
    assert found["sections"][1]["why"] == "Your strongest part."
    assert [s["kind"] for s in found["leave_out"]] == ["hobbies"]
    assert "student or fresher" in ai.calls[0]["user"]
    assert "Weather Desk" in ai.calls[0]["user"]
    assert asha.ok("get", f"/resumes/{resume['id']}") == resume


def test_ai_drafts_an_objective_and_flags_inventions(asha, ai):
    call = ("post", "/sections/objective/draft")
    assert error(asha.call(*call, json={}))["code"] == "nothing_to_use"
    asha.write("projects", "### Weather Desk\n- Python site with forecasts")
    ai.will_say({"text": "Seeks a backend role using Python, with 5 years at Google."})
    found = asha.ok(*call, json={"level": "experienced"})
    assert found["flags"][0]["values"] == ["5", "Google"]
    assert asha.section("objective")["active"] is None


def test_the_new_rules_fit_documents_made_before_them():
    name = f"texume_migrate_{uuid.uuid4().hex[:8]}"

    async def steps():
        client, db = connect(MONGO, name)
        async with client:
            await first.up(db)
            old = {
                "owner_uid": "u",
                "profile_id": ObjectId(),
                "template": {"id": "classic", "name": "C", "preamble": "x", "section_order": []},
                "content": {},
                "tex": "x",
                "previous_tex": None,
                "last_good_tex": None,
                "compile_status": "never",
                "flags": [],
                "revision": 1,
                "created_at": first_date,
                "updated_at": first_date,
            }
            await db.resumes.insert_one(old)
            await second.up(db)
            await db.resumes.update_one({}, {"$set": {"tex": "y", "revision": 2}})
            plan = {"level": None, "order": ["objective"], "chosen": []}
            await db.resumes.update_one({}, {"$set": {"plan": plan}})
            return await db.resumes.find_one({})

    first_date = datetime(2026, 1, 1, tzinfo=UTC)
    try:
        assert asyncio.run(steps())["plan"]["order"] == ["objective"]
    finally:
        with MongoClient(MONGO) as client:
            client.drop_database(name)


def test_the_banner_follows_the_margins():
    async def heights(margin: str) -> list[float]:
        preamble = render.BUILT_IN["banner"].preamble.replace("margin=18mm", margin)
        made = await Compiler(make_settings()).compile(render.render(preamble, render.SAMPLE))
        with contextlib.closing(pypdfium2.PdfDocument(made.pdf)) as pdf:
            page = pdf[0]
            place = page.get_textpage().search("Asha Rao").get_next()
            left, _, _, top = page.get_textpage().get_charbox(place[0])
            return [left / 72 * 25.4, (page.get_height() - top) / 72 * 25.4]

    for left, top in ((6, 6), (18, 18), (30, 12)):
        x, y = asyncio.run(heights(f"left={left}mm,right=20mm,top={top}mm,bottom=10mm"))
        assert abs(x - left) < 1
        assert 8 < y < 16  # inside the band, wherever the text below starts
