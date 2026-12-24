"""The AI services, against recorded kinds of replies (no network)."""

import asyncio
import json

import httpx
import pytest
from conftest import make_settings

from app.services import ai

KEYS = {"gemini_api_key": "gem-key", "groq_api_key": "groq-key", "nvidia_api_key": "nv-key"}
GEMINI = "generativelanguage.googleapis.com"
GROQ = "api.groq.com"
NVIDIA = "integrate.api.nvidia.com"
PICTURE = "data:image/jpeg;base64,xx"


def provider(replies, monkeypatch, **changes):
    seen = []

    def answer(request):
        seen.append(request)
        reply = replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    async def no_wait(_):
        return None

    monkeypatch.setattr(ai.asyncio, "sleep", no_wait)
    made = ai.Services(make_settings(**{**KEYS, **changes}))
    for service in (made.gemini, made.groq, made.nvidia):
        service.client = httpx.AsyncClient(
            base_url=service.client.base_url,
            headers=service.client.headers,
            transport=httpx.MockTransport(answer),
        )
    return made, seen


def hosts(seen):
    return [request.url.host for request in seen]


def reply(text="hello", finish="stop"):
    pieces = [
        {"delta": {"role": "assistant", "content": None, "reasoning_content": "hmm"}},
        *({"delta": {"content": letter}, "finish_reason": None} for letter in text),
        {"delta": {}, "finish_reason": finish},
    ]
    lines = [f"data: {json.dumps({'choices': [piece]})}\n\n" for piece in pieces]
    lines.append('data: {"choices": [], "usage": {}}\n\ndata: [DONE]\n\n')
    return httpx.Response(200, text="".join(lines))


def ask(made, user="user", image_url=None):
    return asyncio.run(made.complete("system", user, image_url))


def test_gemini_reads_pictures(monkeypatch):
    made, seen = provider([reply()], monkeypatch)
    assert ask(made, image_url=PICTURE) == "hello"
    assert str(seen[0].url) == f"https://{GEMINI}/v1beta/openai/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer gem-key"
    content = json.loads(seen[0].content)["messages"][1]["content"]
    assert content[1]["image_url"]["url"] == PICTURE


def test_groq_does_the_text(monkeypatch):
    made, seen = provider([reply()], monkeypatch)
    assert ask(made) == "hello"
    assert str(seen[0].url) == f"https://{GROQ}/openai/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer groq-key"
    assert json.loads(seen[0].content)["model"] == "openai/gpt-oss-120b"


@pytest.mark.parametrize("bad", [httpx.Response(429), httpx.ReadTimeout("slow"), reply("")])
def test_nvidia_steps_in_for_groq_at_once(monkeypatch, bad):
    made, seen = provider([bad, reply()], monkeypatch)
    assert ask(made) == "hello"
    assert hosts(seen) == [GROQ, NVIDIA]
    assert seen[1].headers["authorization"] == "Bearer nv-key"


def test_nvidia_steps_in_for_gemini_after_two_more_tries(monkeypatch):
    made, seen = provider([httpx.Response(503) for _ in range(3)] + [reply()], monkeypatch)
    assert ask(made, image_url=PICTURE) == "hello"
    assert hosts(seen) == [GEMINI] * 3 + [NVIDIA]


def test_text_too_long_for_groqs_limit_goes_to_nvidia(monkeypatch):
    made, seen = provider([reply(), reply()], monkeypatch)
    ask(made, "word " * 1000)
    ask(made, "word " * 5000)
    assert hosts(seen) == [GROQ, NVIDIA]
    asked = json.loads(seen[0].content)
    assert asked["max_tokens"] + 5000 // 3 < 8000


def test_a_service_without_a_key_is_skipped(monkeypatch):
    made, seen = provider([reply()], monkeypatch, groq_api_key="")
    assert ask(made) == "hello"
    assert hosts(seen) == [NVIDIA]
    made, seen = provider([], monkeypatch, groq_api_key="", nvidia_api_key="")
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert seen == []


def test_failures_are_logged_with_the_reason(monkeypatch, caplog):
    down = [{"error": {"message": "temporarily unavailable"}}]
    made, _ = provider([httpx.Response(503, json=down) for _ in range(2)], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert "service=groq reason=http 503 temporarily unavailable" in caplog.text


def test_refused_requests_are_not_quoted_in_the_log(monkeypatch, caplog):
    told = httpx.Response(400, json={"error": {"message": "bad text: my private words"}})
    made, _ = provider([told, told], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert "http 400" in caplog.text
    assert "private" not in caplog.text


@pytest.mark.parametrize("status", [401, 404, 410])
def test_wrong_key_or_retired_model_is_not_retried(monkeypatch, status):
    made, seen = provider([httpx.Response(status), httpx.Response(status)], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made, image_url=PICTURE)
    assert hosts(seen) == [GEMINI, NVIDIA]


@pytest.mark.parametrize(
    "bad", [reply("", "stop"), reply("half", "length"), httpx.Response(200, text="<html>")]
)
def test_unusable_replies(monkeypatch, bad):
    made, _ = provider([bad], monkeypatch, nvidia_api_key="")
    with pytest.raises(ai.AIBadOutput):
        ask(made)
