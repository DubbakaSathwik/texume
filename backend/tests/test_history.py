"""Earlier versions and unfinished work, both kept for 30 days."""

from datetime import UTC, datetime, timedelta

import pytest
from bson import ObjectId
from conftest import error

DOC = "\\documentclass{article}\\begin{document}%s\\end{document}"


@pytest.fixture
def resume(asha):
    return asha.ok("post", "/resumes", json={"template_id": "classic"})


def save(person, resume, text, from_ai=False):
    body = {"tex": DOC % text, "revision": resume["revision"], "from_ai": from_ai}
    return person.ok("put", f"/resumes/{resume['id']}", json=body)


def reasons(person, resume):
    found = person.ok("get", f"/versions?resume={resume['id']}")["items"]
    return [item["reason"] for item in found]


def test_typing_is_one_version_and_changes_are_others(asha, raw_db, resume):
    first = resume["tex"]
    now = save(asha, resume, "one")
    now = save(asha, now, "two")
    assert reasons(asha, resume) == ["edit", "start"]
    now = save(asha, now, "three", from_ai=True)
    now = save(asha, now, "four")
    save(asha, now, "four")  # nothing changed
    assert reasons(asha, resume) == ["edit", "change", "edit", "start"]
    kept = [v["tex"] for v in raw_db.versions.find({"owner_uid": asha.uid}).sort("_id", 1)]
    assert kept == [first, DOC % "two", DOC % "three", DOC % "four"]


def test_a_new_stretch_of_typing_is_a_new_version(asha, raw_db, resume):
    now = save(asha, resume, "one")
    earlier = datetime.now(UTC) - timedelta(minutes=11)
    raw_db.versions.update_many({"owner_uid": asha.uid}, {"$set": {"created_at": earlier}})
    save(asha, now, "two")
    assert reasons(asha, resume) == ["edit", "edit", "start"]


def test_a_version_comes_back_and_can_be_undone(asha, resume):
    now = save(asha, resume, "one")
    now = save(asha, now, "two", from_ai=True)
    old = asha.ok("get", f"/versions?resume={resume['id']}")["items"][1]
    assert old["template_name"] == "Classic"
    pdf = asha.call("post", f"/versions/{old['id']}/compile")
    assert pdf.content.startswith(b"%PDF")
    body = {"revision": now["revision"], "version_id": old["id"]}
    back = asha.ok("post", f"/resumes/{resume['id']}/restore", json=body)
    assert back["tex"] == DOC % "one"
    assert reasons(asha, resume)[0] == "restore"
    again = asha.ok("post", f"/resumes/{resume['id']}/undo", json={"revision": back["revision"]})
    assert again["tex"] == DOC % "two"


def test_versions_of_another_person_or_resume_are_not_found(asha, ravi, resume):
    save(asha, resume, "secret")
    version = asha.ok("get", "/versions")["items"][0]["id"]
    assert ravi.ok("get", f"/versions?resume={resume['id']}")["items"] == []
    assert ravi.call("post", f"/versions/{version}/compile").status_code == 404
    for person in (ravi, asha):
        other = person.ok("post", "/resumes", json={"template_id": "classic"})
        body = {"revision": 1, "version_id": version}
        answer = person.call("post", f"/resumes/{other['id']}/restore", json=body)
        assert answer.status_code == 404
    assert asha.ok("get", "/versions?resume=nope")["items"] == []


def test_the_history_has_an_end(asha, raw_db, resume, monkeypatch):
    monkeypatch.setattr("app.repositories.history.MAX_PER_RESUME", 3)
    now = resume
    for i in range(5):
        now = save(asha, now, str(i), from_ai=True)
    assert reasons(asha, resume) == ["change"] * 3
    newest = raw_db.versions.find_one({"owner_uid": asha.uid}, sort=[("_id", -1)])
    assert newest["tex"] == DOC % "4"


def test_mongodb_removes_everything_after_30_days(asha, raw_db, resume):
    save(asha, resume, "one")
    asha.ok("put", "/drafts/paste", json={"text": "my history"})
    for name in ("versions", "drafts", "reviews"):
        index = raw_db[name].index_information()["remove_expired"]
        assert index["expireAfterSeconds"] == 0
    for name in ("versions", "drafts"):
        doc = raw_db[name].find_one({"owner_uid": asha.uid})
        assert doc["expires_at"] - doc["updated_at"] == timedelta(days=30)
    assert "expires_at" not in raw_db.resumes.find_one({"_id": ObjectId(resume["id"])})


def test_drafts_are_kept_per_person(asha, ravi, resume):
    for key in ("profile", "paste", f"fill:{resume['id']}", f"review:{resume['id']}"):
        assert asha.ok("get", f"/drafts/{key}") == {"text": ""}
        asha.ok("put", f"/drafts/{key}", json={"text": "first"})
        asha.ok("put", f"/drafts/{key}", json={"text": key})
        assert asha.ok("get", f"/drafts/{key}") == {"text": key}
        assert ravi.ok("get", f"/drafts/{key}") == {"text": ""}
    asha.ok("put", "/drafts/paste", json={"text": ""})
    assert asha.ok("get", "/drafts/paste") == {"text": ""}


def test_drafts_only_for_known_places(asha, ravi, resume):
    for key in ("other", "fill:x", "$where", "a" * 100):
        assert asha.call("put", f"/drafts/{key}", json={"text": "x"}).status_code == 422
    answer = ravi.call("put", f"/drafts/fill:{resume['id']}", json={"text": "x"})
    assert error(answer)["code"] == "not_found"


def test_deleting_a_resume_deletes_what_belongs_to_it(asha, raw_db, resume):
    save(asha, resume, "one")
    asha.ok("put", f"/drafts/fill:{resume['id']}", json={"text": "x"})
    asha.ok("put", "/drafts/paste", json={"text": "stays"})
    asha.ok("delete", f"/resumes/{resume['id']}")
    left = {n: raw_db[n].count_documents({"owner_uid": asha.uid}) for n in ("versions", "drafts")}
    assert left == {"versions": 0, "drafts": 1}
