"""ATS reviews: three separate opinions, one of them together, and what is measured."""

import pytest
from conftest import error

from app.services.ai import AIBadOutput, AIUnavailable
from app.services.reviewing import hide, measure


def opinion(score, **more):
    return {
        "score": score,
        "summary": f"Worth {score}.",
        "strengths": ["Weather Desk is clear"],
        "layout": ["One page"],
        "missing": ["No results"],
        "missing_words": ["Kubernetes", "Python", "node.js"],
        "fix_first": ["Add numbers"],
        **more,
    }


FINAL = {
    "score": 99,
    "summary": "A fair start.",
    "agree": ["All want numbers"],
    "differ": ["Groq is stricter"],
    "fix_first": ["Add numbers"],
}
ASK = {"role": "Web developer", "level": "student"}


@pytest.fixture
def resume(asha):
    asha.write("projects", "### Weather Desk | Live demo | 2026\n- Built with Python")
    made = asha.ok("post", "/resumes", json={"template_id": "classic"})
    body = {"sections": ["projects"], "revision": made["revision"]}
    return asha.ok("post", f"/resumes/{made['id']}/fill", json=body)


def ask(person, resume, **more):
    body = {**ASK, "revision": resume["revision"], **more}
    return person.call("post", f"/resumes/{resume['id']}/review", json=body)


def test_three_reviews_and_one_of_them_together(asha, ai, resume):
    ai.will_say(FINAL)
    ai.opinions = {"gemini": opinion(70), "groq": opinion(50), "nvidia": opinion(62)}
    made = ask(asha, resume, job="Python developer who knows Kubernetes").json()
    result = made["result"]
    assert [r["service"] for r in result["reviews"]] == ["gemini", "groq", "nvidia"]
    assert [r["review"]["score"] for r in result["reviews"]] == [70, 50, 62]
    # Python is in the resume, so it cannot be missing
    assert result["reviews"][0]["review"]["missing_words"] == ["Kubernetes", "node.js"]
    assert result["final"]["score"] == 70  # not above the highest review
    asked = [call for call in ai.calls if "by" in call]
    assert len({call["user"] for call in asked}) == 1  # all judge the same thing
    assert "Weather Desk" in asked[0]["user"] and "Kubernetes" in asked[0]["user"]
    assert "Reviewer Groq: score 50" in ai.calls[-1]["user"]
    kept = asha.ok("get", f"/resumes/{resume['id']}/review")["review"]
    assert kept == made
    assert asha.ok("get", "/me")["ai_actions_left"] == 999


def test_contact_details_are_not_sent(asha, ai, resume):
    ai.will_say(FINAL)
    ai.opinions = dict.fromkeys(("gemini", "groq", "nvidia"), opinion(60))
    assert ask(asha, resume).status_code == 200
    profile = asha.ok("get", "/me")["profile"]
    for call in ai.calls:
        assert profile["full_name"] not in call["user"]
        assert profile["email"] not in call["user"]


def test_a_missing_service_is_named_and_the_others_count(asha, ai, resume):
    ai.will_say(FINAL)
    ai.opinions = {"gemini": AIUnavailable("x"), "groq": opinion(50), "nvidia": opinion(62)}
    result = ask(asha, resume).json()["result"]
    assert result["reviews"][0] == {"service": "gemini", "review": None}
    assert result["final"]["score"] == 62


def test_one_review_needs_no_review_of_reviews(asha, ai, resume):
    ai.will_say()
    ai.opinions = {"gemini": AIUnavailable("x"), "groq": AIBadOutput("x"), "nvidia": opinion(62)}
    assert ask(asha, resume).json()["result"]["final"] is None


def test_three_reviews_survive_a_failed_last_step(asha, ai, resume):
    ai.will_say(AIUnavailable("x"))
    ai.opinions = dict.fromkeys(("gemini", "groq", "nvidia"), opinion(60))
    result = ask(asha, resume).json()["result"]
    assert result["final"] is None
    assert all(r["review"] for r in result["reviews"])


def test_nothing_is_counted_when_all_fail(asha, ai, resume):
    ai.will_say()
    ai.opinions = dict.fromkeys(("gemini", "groq", "nvidia"), AIUnavailable("x"))
    assert error(ask(asha, resume))["code"] == "ai_busy"
    assert asha.ok("get", "/me")["ai_actions_left"] == 1000
    assert asha.ok("get", f"/resumes/{resume['id']}/review")["review"] is None


def test_only_students_may_skip_the_job_description(asha, ai, resume):
    refused = ask(asha, resume, level="experienced")
    assert refused.status_code == 422
    assert "job" in error(refused)["fields"]
    assert ask(asha, resume, role="").status_code == 422


def test_a_broken_resume_is_not_reviewed(asha, ai, resume):
    body = {"tex": "\\documentclass{article}\\begin{document}\\nope", "revision": 2}
    saved = asha.ok("put", f"/resumes/{resume['id']}", json=body)
    assert error(ask(asha, saved))["code"] == "latex_error"


def test_a_resume_changed_meanwhile_is_not_reviewed(asha, ai, resume):
    assert ask(asha, {**resume, "revision": 1}).status_code == 409


def test_measuring():
    page = "Asha asha@example.com +91 98765 43210 " + "word " * 80
    found = {c.name: c.ok for c in measure([page], "")}
    assert all(found.values())
    side = {c.name: c.ok for c in measure(["short"] * 3, r"\begin{resumesidebar}")}
    assert not any(side.values())
    years = {c.name: c.ok for c in measure(["2019 - 2023, 2024 - 2028"], "")}
    assert not years["Phone"]


def test_hiding():
    text = (
        "ASHA RAO asha@example.com (+91) 98765-43210 https://a.example/x github.com/asha 2024-2028"
    )
    assert hide(text, "Asha Rao") == "[name] [email] ([phone] [link] [link] 2024-2028"
    assert "Node.js" in hide("Node.js and ASP.NET", "")
