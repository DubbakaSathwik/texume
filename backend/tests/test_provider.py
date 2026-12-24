"""The NVIDIA client, against recorded kinds of replies (no network)."""

import asyncio
import json

import httpx
import pytest
from conftest import make_settings

from app.services import ai


def provider(replies, monkeypatch, key="test-key"):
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
    made = ai.NvidiaProvider(make_settings(nvidia_api_key=key))
    made._client = httpx.AsyncClient(
        base_url=made._client.base_url,
        headers=made._client.headers,
        transport=httpx.MockTransport(answer),
    )
    return made, seen


def reply(text="hello", finish="stop"):
    pieces = [
        {"delta": {"role": "assistant", "content": None, "reasoning_content": "hmm"}},
        *({"delta": {"content": letter}, "finish_reason": None} for letter in text),
        {"delta": {}, "finish_reason": finish},
    ]
    lines = [f"data: {json.dumps({'choices': [piece]})}\n\n" for piece in pieces]
    lines.append('data: {"choices": [], "usage": {}}\n\ndata: [DONE]\n\n')
    return httpx.Response(200, text="".join(lines))


def ask(made, **options):
    return asyncio.run(made.complete("system", "user", **options))


def test_request_shape(monkeypatch):
    made, seen = provider([reply()], monkeypatch)
    assert ask(made, image_url="data:image/jpeg;base64,xx") == "hello"
    assert str(seen[0].url) == "https://integrate.api.nvidia.com/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer test-key"
    content = json.loads(seen[0].content)["messages"][1]["content"]
    assert content[1]["image_url"]["url"].startswith("data:image/jpeg")


def test_thinking_can_be_turned_off(monkeypatch):
    made, seen = provider([reply(), reply()], monkeypatch)
    ask(made)
    ask(made, think=False)
    first, second = (json.loads(request.content) for request in seen)
    assert "chat_template_kwargs" not in first
    assert second["chat_template_kwargs"] == {"enable_thinking": False}


def test_short_failures_are_retried(monkeypatch, caplog):
    down = {"error": {"message": "screening is temporarily unavailable"}}
    made, seen = provider([httpx.Response(503, json=down) for _ in range(4)], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert len(seen) == 4
    assert "http 503 screening is temporarily unavailable" in caplog.text


def test_refused_requests_are_not_quoted_in_the_log(monkeypatch, caplog):
    told = httpx.Response(400, json={"error": {"message": "bad text: my private words"}})
    made, _ = provider([told], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert "http 400" in caplog.text
    assert "private" not in caplog.text


def test_busy_provider_is_tried_again(monkeypatch):
    made, seen = provider([httpx.Response(429), reply()], monkeypatch)
    assert ask(made) == "hello"
    made, seen = provider([httpx.Response(503), httpx.ReadTimeout("slow")], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert len(seen) == 2


@pytest.mark.parametrize("status", [401, 404, 410])
def test_wrong_key_or_retired_model_is_not_retried(monkeypatch, status):
    made, seen = provider([httpx.Response(status)], monkeypatch)
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert len(seen) == 1


@pytest.mark.parametrize(
    "bad", [reply("", "stop"), reply("half", "length"), httpx.Response(200, text="<html>")]
)
def test_unusable_replies(monkeypatch, bad):
    made, _ = provider([bad], monkeypatch)
    with pytest.raises(ai.AIBadOutput):
        ask(made)


def test_no_key_means_ai_is_unavailable(monkeypatch):
    made, seen = provider([], monkeypatch, key="")
    with pytest.raises(ai.AIUnavailable):
        ask(made)
    assert seen == []
