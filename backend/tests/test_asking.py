"""Asking AI about a resume: exact small changes, checked, and never saved by themselves."""

import time

import pytest
from conftest import error

from app.services.ai import AIBadOutput
from app.services.asking import Change, apply, new_facts, read, words_of


def answer(reply, *changes):
    blocks = [f"<<<<<<< FIND\n{old}\n=======\n{new}\n>>>>>>> REPLACE" for old, new in changes]
    return "\n".join([f"REPLY: {reply}", *blocks])


@pytest.fixture
def resume(asha):
    asha.write("projects", "### Weather Desk\n- Shows 40 city forecasts")
    made = asha.ok("post", "/resumes", json={"template_id": "classic"})
    body = {"sections": ["projects"], "answers": {}, "revision": made["revision"]}
    return asha.ok("post", f"/resumes/{made['id']}/fill", json=body)


def ask(person, resume, message="Shorten it", **more):
    body = {"revision": resume["revision"], "message": message, **more}
    return person.call("post", f"/resumes/{resume['id']}/ask", json=body)


POINT = r"\point{Shows 40 city forecasts}"


def test_a_change_is_proposed_but_not_saved(asha, ai, resume):
    ai.will_say(answer("I shortened it.", (POINT, r"\point{Shows forecasts}")))
    found = ask(asha, resume).json()
    assert found["reply"] == "I shortened it."
    assert found["changes"] == [{"old": POINT, "new": r"\point{Shows forecasts}"}]
    assert found["flags"] == []
    assert found["pages"] == 1
    assert asha.ok("get", f"/resumes/{resume['id']}")["tex"] == resume["tex"]

    body = {"tex": found["tex"], "revision": resume["revision"], "from_ai": True}
    saved = asha.ok("put", f"/resumes/{resume['id']}", json=body)
    assert "Shows forecasts" in saved["tex"]
    assert saved["can_undo"]
    undone = asha.ok("post", f"/resumes/{resume['id']}/undo", json={"revision": saved["revision"]})
    assert undone["tex"] == resume["tex"]


def test_a_question_gets_an_answer_without_changes(asha, ai, resume):
    ai.will_say("REPLY: Yes, one page is enough.")
    found = ask(asha, resume, "Is one page enough?").json()
    assert found["reply"] == "Yes, one page is enough."
    assert (found["tex"], found["changes"]) == (None, [])


def test_invented_facts_are_pointed_out(asha, ai, resume):
    better = r"\point{Shows forecasts for 90 cities, used by Google}"
    ai.will_say(answer("Done.", (POINT, better)))
    assert ask(asha, resume).json()["flags"][0]["values"] == ["90", "Google"]
    ai.will_say(answer("Done.", (POINT, better)))
    found = ask(asha, resume, "Say it covers 90 cities and Google uses it").json()
    assert found["flags"] == []


def test_a_change_that_breaks_the_pdf_is_tried_again(asha, ai, resume):
    bad = answer("Done.", (POINT, r"\oops{x}"))
    ai.will_say(bad, answer("Done.", ("not there", "x")), answer("Done.", (POINT, r"\point{Ok}")))
    assert ask(asha, resume).json()["changes"][0]["new"] == r"\point{Ok}"
    assert "Undefined control sequence" in ai.calls[1]["user"]
    assert "appears nowhere" in ai.calls[2]["user"]
    ai.will_say(bad, bad, bad)
    assert error(ask(asha, resume))["code"] == "ai_bad_answer"


def test_the_ai_sees_errors_pages_and_the_conversation(asha, ai, resume):
    ai.will_say("REPLY: Hello.")
    ask(asha, resume, earlier=[{"who": "you", "text": "Hi there"}, {"who": "ai", "text": "Yes?"}])
    seen = ai.calls[0]["user"]
    assert "a PDF with 1 page" in seen
    assert "Person: Hi there" in seen
    broken = resume["tex"].replace(POINT, r"\pointt{x}")
    body = {"tex": broken, "revision": resume["revision"]}
    saved = asha.ok("put", f"/resumes/{resume['id']}", json=body)
    ai.will_say(answer("Fixed.", (r"\pointt{x}", r"\point{x}")))
    assert ask(asha, saved, "Fix the error").json()["pages"] == 1
    assert "does not compile" in ai.calls[0]["user"]


def test_bad_requests(asha, ravi, ai, resume):
    ai.will_say()
    assert ask(asha, {**resume, "revision": 1}).status_code == 409
    assert ask(ravi, resume).status_code in (404, 409)
    assert ask(asha, resume, "").status_code == 422
    assert ask(asha, resume, "x" * 1001).status_code == 422


def test_changes_need_one_clear_place():
    tex = "\\point{a}\n\\point{b}\n\\point{a}\n"
    with pytest.raises(AIBadOutput, match="more than once"):
        apply(tex, [Change(r"\point{a}", "x")])
    with pytest.raises(AIBadOutput, match="empty"):
        apply(tex, [Change("  ", "x")])
    assert apply(tex, [Change(r"\point{b}", "")])[0] == "\\point{a}\n\\point{a}\n"
    assert apply("one\n  two", [Change("one two", "three")])[0] == "three"
    assert apply(tex, [Change(r"\point{b}", r"\point{b}")]) == (tex, [])


def test_reading_answers():
    fenced = "**REPLY:** Done.\n```latex\n<<<<<<< FIND\na\n=======\nb\n>>>>>>> REPLACE\n```"
    assert read(fenced) == ("Done.", [Change("a", "b")])
    assert read("Just words")[0] == "Just words"
    for bad in ("", "REPLY: x\n<<<<<<< FIND\na\n======="):
        with pytest.raises(AIBadOutput):
            read(bad)


def test_the_look_is_not_checked_for_facts():
    tex = "\\usepackage[margin=18mm]{geometry}\n\\begin{document}\n\\point{a}\n"
    look = Change("[margin=18mm]", "[margin=12mm]")
    assert new_facts(tex, [look], "") == []
    space = Change(r"\point{a}", r"\vspace{7pt}\point{a}")
    assert new_facts(tex, [space], "a") == []


@pytest.mark.parametrize("piece", ["\\href[", "\\href{", "\\href[]", "%", "\\", "{", "\\hspace*"])
def test_strange_text_is_read_quickly(piece):
    started = time.perf_counter()
    words_of(piece * (100_000 // len(piece)))
    assert time.perf_counter() - started < 1
    assert words_of(r"\href{https://a.example/1}{My site} 20\% \vspace{3pt}").split() == [
        "My", "site", ".", "20%",
    ]  # fmt: skip
