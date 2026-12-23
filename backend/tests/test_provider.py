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
    choice = {"message": {"content": text}, "finish_reason": finish}
    return httpx.Response(200, json={"choices": [choice]})


def ask(made, **options):
    return asyncio.run(made.complete("system", "user", **options))


def test_request_shape(monkeypatch):
    made, seen = provider([reply()], monkeypatch)
    assert ask(made, image_url="data:image/jpeg;base64,xx") == "hello"
    assert str(seen[0].url) == "https://integrate.api.nvidia.com/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer test-key"
    content = json.loads(seen[0].content)["messages"][1]["content"]
    assert content[1]["image_url"]["url"].startswith("data:image/jpeg")


def test_busy_provider_is_tried_twice(monkeypatch):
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
