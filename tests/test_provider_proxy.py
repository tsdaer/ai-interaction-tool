from __future__ import annotations

import httpx
import pytest

from ai_interaction_tool.providers.openai import OpenAIProvider
from ai_interaction_tool.schemas import ImageRequest, ProviderConfig, ProviderName


class DummyAsyncClient:
    captured_options: dict[str, object] | None = None
    captured_request: dict[str, object] | None = None

    def __init__(self, **kwargs: object) -> None:
        DummyAsyncClient.captured_options = kwargs

    async def __aenter__(self) -> DummyAsyncClient:
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        return None

    async def post(self, url: str, json: dict[str, object], headers: dict[str, str]) -> httpx.Response:
        DummyAsyncClient.captured_request = {
            "url": url,
            "json": json,
            "headers": headers,
        }
        return httpx.Response(
            200,
            json={"data": [{"b64_json": "ZmFrZQ=="}]},
            request=httpx.Request("POST", url),
        )


@pytest.mark.asyncio
async def test_openai_provider_uses_configured_proxy(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("ai_interaction_tool.providers.base.httpx.AsyncClient", DummyAsyncClient)
    provider = OpenAIProvider(
        ProviderConfig(
            provider=ProviderName.OPENAI,
            api_key="openai-key",
            base_url="https://api.openai.com/v1",
            image_model="gpt-image-1",
            proxy_url="http://127.0.0.1:7890",
            timeout_seconds=45,
        )
    )

    result = await provider.generate_images(ImageRequest(prompt="A proxy test"))

    assert result[0].b64_json == "ZmFrZQ=="
    assert DummyAsyncClient.captured_options == {
        "timeout": 45,
        "proxy": "http://127.0.0.1:7890",
    }
    assert DummyAsyncClient.captured_request == {
        "url": "https://api.openai.com/v1/images/generations",
        "json": {
            "model": "gpt-image-1",
            "prompt": "A proxy test",
            "size": "1024x1024",
            "n": 1,
        },
        "headers": {"Authorization": "Bearer openai-key"},
    }
