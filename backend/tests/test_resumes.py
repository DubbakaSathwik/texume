"""Templates, AI fill, compile, repair and import, with the real compiler."""

import io

import httpx
import pytest
from conftest import error, make_settings
from pdf import pdf_words
from PIL import Image

from app.services import design, render
from app.services.ai import AIUnavailable
from app.services.importing import exact_colours
from app.services.repair import visible_words


def new_resume(person, template="classic"):
    return person.ok("post", "/resumes", json={"template_id": template})


def fill(person, resume, sections, answers=None):
    body = {"sections": sections, "revision": resume["revision"], "answers": answers or {}}
    return person.call("post", f"/resumes/{resume['id']}/fill", json=body)


def save(person, resume, tex):
    body = {"tex": tex, "revision": resume["revision"]}
    return person.ok("put", f"/resumes/{resume['id']}", json=body)


def test_whole_path_from_details_to_pdf(asha, ai):
    asha.write("projects", "### Weather Desk | Live demo | 2026\n- 100% R&D")
    asha.write("tech_stack", "- Python\n- C#")
    for template in ("classic", "centered", "banner"):
        resume = new_resume(asha, template)
        ai.will_say()  # structured text needs no AI
        filled = fill(asha, resume, ["projects", "tech_stack"]).json()
        pdf = asha.ok("post", f"/resumes/{resume['id']}/compile")
        assert pdf.headers["x-page-count"] == "1"
        text = pdf_words(pdf.content)
        for part in ("Asha Rao", "github.com/asharao", "Weather Desk", "100% R&D", "Python, C#"):
            assert part in text
        assert filled["can_undo"]
        assert asha.ok("get", f"/resumes/{resume['id']}")["compile_status"] == "ok"


def test_questions_about_missing_details(asha):
    asha.write("experience", "### Web intern | Campus Lab\n- Built pages")
    resume = new_resume(asha)
    body = {"sections": ["experience", "education"]}
    asked = asha.ok("post", f"/resumes/{resume['id']}/fill/check", json=body)["questions"]
    assert [q["id"] for q in asked] == [
        "date:experience:0",
        "section:education",
    ]
    assert asked[0]["prompt"] == "When was Web intern?"


def test_answers_are_used_and_skips_leave_no_heading(asha, ai):
    asha.write("experience", "### Web intern | Campus Lab\n- Built pages")
    resume = new_resume(asha)
    answers = {
        "date:experience:0": "June 2026",
        "section:certificates": "Python basics, Campus Lab",
        "section:hobbies": "never asked, so ignored",
    }
    ai.will_say()
    fill(asha, resume, ["experience", "education", "certificates"], answers).raise_for_status()
    text = pdf_words(asha.ok("post", f"/resumes/{resume['id']}/compile").content)
    assert "June 2026" in text
    assert "Certificates" in text
    assert "Python basics, Campus Lab" in text
    assert "Education" not in text
    assert "never asked" not in text
    kept = asha.section("certificates")["active"]
    assert kept["text"] == "Python basics, Campus Lab"
    assert kept["source"] == "answer"


def test_loose_text_goes_through_ai_and_is_checked(asha, ai):
    asha.write("projects", "I built Weather Desk in 2026. It shows forecasts. Also made Notes App.")
    resume = new_resume(asha)
    ai.will_say(
        {
            "sections": [
                {
                    "kind": "projects",
                    "entries": [
                        {"title": "Weather Desk", "date": "2026", "points": ["Shows forecasts"]}
                    ],
                },
                {"kind": "experience", "entries": [{"title": "Invented job"}]},
            ]
        }
    )
    filled = fill(asha, resume, ["projects"]).json()
    assert "Invented job" not in filled["tex"]
    assert [f["kind"] for f in filled["flags"]] == ["not_placed"]
    assert "Notes App" in filled["flags"][0]["text"]


def test_resume_is_a_snapshot(asha, ai):
    asha.write("hobbies", "- Chess")
    resume = new_resume(asha)
    filled = fill(asha, resume, ["hobbies"]).json()
    asha.write("hobbies", "- Painting")
    now = asha.ok("get", f"/resumes/{resume['id']}")
    assert "Chess" in now["tex"]
    again = fill(asha, filled, ["hobbies"]).json()
    assert "Painting" in again["tex"]


def test_nothing_to_fill(asha):
    response = fill(asha, new_resume(asha), ["projects"])
    assert error(response)["code"] == "nothing_to_fill"


def test_failed_ai_leaves_the_resume_alone(asha, ai):
    asha.write("projects", "Loose words about my work, no shape at all")
    resume = new_resume(asha)
    ai.will_say(AIUnavailable("x"))
    assert fill(asha, resume, ["projects"]).status_code == 503
    assert asha.ok("get", f"/resumes/{resume['id']}") == resume


def test_edit_compile_error_and_last_working_version(asha):
    resume = new_resume(asha)
    one = f"/resumes/{resume['id']}"
    asha.ok("post", f"{one}/compile")
    broken = save(asha, resume, resume["tex"].replace(r"\end{document}", "\\oops\n\\end{document}"))
    response = asha.call("post", f"{one}/compile")
    assert response.status_code == 422
    details = error(response)["details"]
    line = broken["tex"].split("\n").index("\\oops") + 1
    assert details["errors"][0]["line"] == line
    assert details["has_working_version"]
    assert asha.ok("get", one)["compile_status"] == "failed"
    old = asha.ok("post", f"{one}/compile", params={"version": "last_working"})
    assert "Asha Rao" in pdf_words(old.content)


def test_stale_edit_is_refused(asha):
    resume = new_resume(asha)
    save(asha, resume, "one")
    body = {"tex": "two", "revision": resume["revision"]}
    assert asha.call("put", f"/resumes/{resume['id']}", json=body).status_code == 409


def test_undo_and_redo(asha, ai):
    asha.write("hobbies", "- Chess")
    resume = new_resume(asha)
    filled = fill(asha, resume, ["hobbies"]).json()
    one = f"/resumes/{resume['id']}/undo"
    undone = asha.ok("post", one, json={"revision": filled["revision"]})
    assert undone["tex"] == resume["tex"]
    redone = asha.ok("post", one, json={"revision": undone["revision"]})
    assert redone["tex"] == filled["tex"]


def block(tex):
    return f"```latex\n{tex}\n```"


def test_repair_fixes_a_broken_document(asha, ai):
    resume = new_resume(asha)
    good = resume["tex"]
    broken = save(asha, resume, good.replace(r"\begin{document}", "\\begin{document}\n\\oops"))
    ai.will_say(block(good))
    result = asha.ok(
        "post", f"/resumes/{resume['id']}/repair", json={"revision": broken["revision"]}
    )
    assert result["fixed"]
    assert result["attempts"] == 1
    assert result["resume"]["compile_status"] == "ok"
    assert result["resume"]["can_undo"]
    assert "oops" in ai.calls[0]["user"]


def test_repair_stops_after_three_and_keeps_the_text(asha, ai):
    resume = new_resume(asha)
    broken = save(asha, resume, resume["tex"].replace(r"\end{document}", "\\oops\n\\end{document}"))
    ai.will_say(
        "I cannot help",
        block(broken["tex"].replace("Asha Rao", "Someone Else").replace("\\oops", "")),
        block(broken["tex"]),
    )
    result = asha.ok(
        "post", f"/resumes/{resume['id']}/repair", json={"revision": broken["revision"]}
    )
    assert not result["fixed"]
    assert result["attempts"] == 3
    assert result["errors"][0]["line"]
    assert ai.replies == []
    assert asha.ok("get", f"/resumes/{resume['id']}")["tex"] == broken["tex"]


def test_repair_of_a_working_document_uses_no_ai(asha, ai):
    resume = new_resume(asha)
    ai.will_say()
    result = asha.ok("post", f"/resumes/{resume['id']}/repair", json={"revision": 1})
    assert result["fixed"]
    assert result["attempts"] == 0


def test_visible_words_notice_real_changes_only():
    base = r"\begin{document}\section{Work} 5\% growth % note" + "\n\\end{document}"
    same = r"\begin{document}\section*{Work} \textbf{5\%} growth \end{document}"
    assert visible_words(base) == visible_words(same)
    assert visible_words(base) != visible_words(base.replace("5", "50"))
    assert visible_words(base) != visible_words(base.replace("growth", ""))


def picture(kind="PNG", size=(600, 850), mode="RGB"):
    out = io.BytesIO()
    Image.new(mode, size, "white").save(out, kind)
    return out.getvalue()


def send_picture(person, data, name="My look"):
    return person.call("post", "/templates/import", content=data, params={"name": name})


LOOK = {
    "font": "helvetica",
    "header_align": "center",
    "name": {"size_pt": 26, "capitals": True, "color": "#1f3a5f"},
    "headings": {"line": "below", "color": "nonsense"},
    "section_order": ["education", "projects", "bogus"],
}
SIDEBAR = {
    **LOOK,
    "band": {"color": "333333", "height_mm": 40},
    "sidebar": {
        "side": "left",
        "color": "1F3A5F",
        "width_percent": 36,
        "sections": ["education"],
        "contact": True,
    },
}


@pytest.mark.parametrize("kind", ["PNG", "JPEG", "PDF"])
def test_import_makes_a_usable_template(asha, ai, kind):
    ai.will_say(LOOK)
    response = send_picture(asha, picture(kind))
    assert response.status_code == 201, response.text
    template = response.json()
    assert template["section_order"] == ["education", "projects"]
    assert ai.calls[0]["image_url"].startswith("data:image/jpeg;base64,")
    assert "ASHA RAO" in pdf_words(asha.ok("get", f"/templates/{template['id']}/preview").content)

    asha.write("projects", "### Weather Desk")
    asha.write("education", "### B.E. Computer Science")
    resume = new_resume(asha, template["id"])
    assert resume["template_order"] == ["education", "projects"]
    fill(asha, resume, resume["template_order"]).raise_for_status()
    asha.ok("delete", f"/templates/{template['id']}")
    text = pdf_words(asha.ok("post", f"/resumes/{resume['id']}/compile").content)
    assert text.index("Education") < text.index("Projects")


def text_pdf():
    """A PDF with real text, made by the compiler from a built-in template."""
    look = render.BUILT_IN["classic"]
    tex = render.render(look.preamble, render.SAMPLE)
    settings = make_settings()
    answer = httpx.post(
        f"{settings.compiler_url}/compile",
        json={"tex": tex},
        headers={"X-Compiler-Secret": settings.compiler_shared_secret.get_secret_value()},
        timeout=60,
    )
    return answer.content


def test_a_pdf_is_shown_together_with_its_exact_values(asha, ai):
    ai.will_say(LOOK)
    assert send_picture(asha, text_pdf()).status_code == 201
    call = ai.calls[0]
    assert call["image_url"].startswith("data:image/jpeg;base64,")
    assert "Page 595 x 842 pt" in call["user"]
    assert "Margins: left 18 mm" in call["user"]
    assert "Bold 12.0pt #000000] Projects" in call["user"]


def test_colours_come_from_the_file_when_it_has_them():
    seen = {"band": {"color": "#2B2B2B"}, "name": {"color": "e34a33"}, "font": "times"}
    known = {"333333", "DC3522", "000000"}
    assert exact_colours(seen, known) == {
        "band": {"color": "333333"},
        "name": {"color": "DC3522"},
        "font": "times",
    }
    assert exact_colours({"color": "0000FF"}, known) == {"color": "0000FF"}
    assert exact_colours(seen, set()) == seen


def test_a_sidebar_keeps_its_sections_when_a_resume_is_filled(asha, ai):
    ai.will_say(SIDEBAR)
    template = send_picture(asha, picture()).json()
    asha.write("projects", "### Weather Desk")
    asha.write("education", "### B.E. Computer Science")
    resume = new_resume(asha, template["id"])
    fill(asha, resume, ["projects", "education"]).raise_for_status()
    tex = asha.ok("get", f"/resumes/{resume['id']}")["tex"]
    side, main = tex.split("\\begin{resumemain}")
    assert "Computer Science" in side
    assert "Weather Desk" in main
    text = pdf_words(asha.ok("post", f"/resumes/{resume['id']}/compile").content)
    for words in ("CONTACT", "Contact", "Weather Desk", "Computer Science"):
        assert words.casefold() in text.casefold()


NOTED = {**LOOK, "extras": ["The role is grey"]}


def test_notes_on_the_look_are_added_by_the_second_ai(asha, ai):
    draft = design.preamble(design.Design.model_validate(NOTED))
    better = draft + "\n% role in grey\n\\colorlet{role}{gray}\n"
    ai.will_say(NOTED, block(better))
    template = send_picture(asha, picture()).json()
    assert "% role in grey" in template["preamble"]
    assert ai.calls[1]["image_url"] is None
    assert "The role is grey" in ai.calls[1]["user"]


@pytest.mark.parametrize(
    "change",
    [
        lambda tex: tex + "\n\\oops",
        lambda tex: tex + "\n\\renewcommand{\\resumeheader}[3]{#1 #3}",
        lambda tex: tex + "\n\\renewcommand{\\point}[1]{\\newpage #1}",
        lambda tex: tex + "\n% Sections in the sidebar: education",
        lambda tex: tex + "\n\\includegraphics{x}",
        lambda tex: tex + "\n\\renewcommand{\\items}[1]{\\underline{#1}\\par}",
    ],
    ids=[
        "does not compile",
        "drops the role",
        "more pages",
        "other columns",
        "a picture",
        "cannot wrap",
    ],
)
def test_a_worse_second_answer_is_not_used(asha, ai, change):
    draft = design.preamble(design.Design.model_validate(NOTED))
    ai.will_say(NOTED, block(change(draft)))
    assert send_picture(asha, picture()).json()["preamble"].strip() == draft.strip()
    ai.will_say(NOTED, AIUnavailable("busy"))
    assert send_picture(asha, picture()).status_code == 201


def test_import_says_when_the_ai_cannot_see(asha, ai):
    ai.will_say(AIUnavailable("http 503"))
    response = send_picture(asha, picture())
    assert response.status_code == 503
    assert error(response)["code"] == "ai_cannot_see"
    ai.will_say(AIUnavailable("http 503"), LOOK)  # a PDF still has its exact values
    assert send_picture(asha, text_pdf()).status_code == 201
    assert ai.calls[1]["image_url"] is None
    ai.will_say(AIUnavailable("http 503"), AIUnavailable("http 503"))
    assert error(send_picture(asha, text_pdf()))["code"] == "ai_busy"


def test_import_asks_again_when_the_answer_is_unusable(asha, ai):
    ai.will_say("sorry", LOOK)
    assert send_picture(asha, picture()).status_code == 201
    assert "could not be used" in ai.calls[1]["user"]
    ai.will_say("sorry", {"font": "times"})
    assert error(send_picture(asha, picture()))["code"] == "ai_bad_answer"
    assert len(asha.ok("get", "/templates")) == 4


@pytest.mark.parametrize(
    ("data", "status"),
    [
        (b"", 415),
        (b"<svg onload=alert(1)>", 415),
        (b"GIF89a....", 415),
        (b"PK\x03\x04 zip", 415),
        (b"%PDF-1.7 broken", 422),
        (b"\x89PNG\r\n\x1a\n broken", 422),
        (b"\xff\xd8\xff broken", 422),
        (b"\x89PNG" + b"0" * 8_100_000, 413),
    ],
    ids=["empty", "svg", "gif", "zip", "bad pdf", "bad png", "bad jpg", "huge"],
)
def test_wrong_files_are_refused_without_ai(asha, ai, data, status):
    ai.will_say()
    assert send_picture(asha, data).status_code == status


def test_picture_bomb_is_refused(asha, ai):
    ai.will_say()
    assert send_picture(asha, picture(size=(20_000, 20_000), mode="1")).status_code == 422


def test_template_edits_must_still_compile(asha, ai):
    ai.will_say(LOOK)
    template = send_picture(asha, picture()).json()
    one = f"/templates/{template['id']}"
    good = template["preamble"]
    for preamble in (good + "\\oops", "\\documentclass{article}", good + "\\begin{document}"):
        response = asha.call("patch", one, json={"revision": 1, "preamble": preamble})
        assert response.status_code == 422
        assert error(response)["code"] == "template_invalid"
    renamed = asha.ok("patch", one, json={"revision": 1, "name": "Better"})
    assert (renamed["name"], renamed["revision"]) == ("Better", 2)
    assert asha.call("patch", one, json={"revision": 1, "name": "Late"}).status_code == 409


def test_built_in_templates_cannot_be_changed(asha):
    assert (
        asha.call("patch", "/templates/classic", json={"revision": 0, "name": "x"}).status_code
        == 404
    )
    assert asha.call("delete", "/templates/classic").status_code == 404


def test_resume_list_is_paged_newest_first(asha):
    made = [new_resume(asha)["id"] for _ in range(3)]
    first = asha.ok("get", "/resumes", params={"size": 2})
    second = asha.ok("get", "/resumes", params={"size": 2, "page": 2})
    assert [r["id"] for r in first["items"] + second["items"]] == made[::-1]
    assert (first["has_more"], second["has_more"]) == (True, False)
    assert "tex" not in first["items"][0]
    assert asha.call("get", "/resumes", params={"size": 500}).status_code == 422


def test_sleeping_compiler_gives_a_clear_message(asha, app, monkeypatch):
    import httpx

    resume = new_resume(asha)
    dead = httpx.AsyncClient(base_url="http://127.0.0.1:1")
    monkeypatch.setattr(app.state.compiler, "_client", dead)
    response = asha.call("post", f"/resumes/{resume['id']}/compile")
    assert response.status_code == 503
    assert error(response)["code"] == "compiler_starting"
    assert response.headers["retry-after"] == "10"
