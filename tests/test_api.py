from __future__ import annotations

from collections.abc import AsyncIterator
from pathlib import Path

from fastapi.testclient import TestClient

from ai_interaction_tool.app import create_app
from ai_interaction_tool.providers.base import BaseProvider, ProviderError, UnsupportedCapabilityError
from ai_interaction_tool.schemas import (
    AppSettingsUpdate,
    ChatChunk,
    ChatRequest,
    ImageRequest,
    ImageResult,
    ProviderConfig,
    ProviderConfigUpdate,
    ProviderName,
)
from ai_interaction_tool.settings_store import SettingsStore


class FakeProvider(BaseProvider):
    async def stream_chat(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        if request.model == "error":
            raise ProviderError("Upstream timeout")
        yield ChatChunk(content="hello")
        yield ChatChunk(content=" world")
        yield ChatChunk(type="done")

    async def generate_images(self, request: ImageRequest) -> list[ImageResult]:
        if self.config.provider == ProviderName.ANTHROPIC:
            raise UnsupportedCapabilityError("This provider does not support image generation yet.")
        if request.prompt == "explode":
            raise ProviderError("Something went wrong")
        return [
            ImageResult(
                b64_json="ZmFrZQ==",
                mime_type="image/png",
                revised_prompt=request.prompt,
            )
        ]


def _client(tmp_path: Path) -> TestClient:
    store = SettingsStore(tmp_path / "settings.json")
    store.update(
        AppSettingsUpdate(
            chat_provider=ProviderName.OPENAI,
            image_provider=ProviderName.OPENAI,
            providers={
                ProviderName.OPENAI: ProviderConfigUpdate(api_key="openai-key"),
                ProviderName.ANTHROPIC: ProviderConfigUpdate(api_key="anthropic-key"),
                ProviderName.GEMINI: ProviderConfigUpdate(api_key="gemini-key"),
            },
        )
    )

    def factory(config: ProviderConfig) -> FakeProvider:
        return FakeProvider(config)

    app = create_app(store=store, provider_factory=factory)
    return TestClient(app)


def test_health_endpoint(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_capabilities_endpoint(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.get("/api/providers/capabilities")
    assert response.status_code == 200
    providers = {item["provider"] for item in response.json()}
    assert providers == {"openai", "anthropic", "gemini"}


def test_get_and_put_settings(tmp_path: Path) -> None:
    client = _client(tmp_path)

    response = client.get("/api/settings")
    assert response.status_code == 200
    assert response.json()["providers"]["openai"]["api_key_set"] is True
    assert response.json()["providers"]["openai"]["proxy_url"] == ""

    update = {
        "chat_provider": "gemini",
        "image_provider": "openai",
        "providers": {
            "gemini": {
                "chat_model": "gemini-2.5-pro",
                "proxy_url": "http://127.0.0.1:7890",
            },
            "openai": {"image_model": "gpt-image-1"},
        },
    }
    put_response = client.put("/api/settings", json=update)
    assert put_response.status_code == 200
    assert put_response.json()["chat_provider"] == "gemini"
    assert put_response.json()["providers"]["gemini"]["proxy_url"] == "http://127.0.0.1:7890"


def test_chat_stream_endpoint(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.post(
        "/api/chat/stream",
        json={
            "provider": "openai",
            "messages": [{"role": "user", "content": "Hello"}],
        },
    )
    assert response.status_code == 200
    body = response.text
    assert '"content": "hello"' in body
    assert '"content": " world"' in body
    assert '"type": "done"' in body


def test_chat_stream_surfaces_safe_errors(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.post(
        "/api/chat/stream",
        json={
            "provider": "openai",
            "model": "error",
            "messages": [{"role": "user", "content": "Hello"}],
        },
    )
    assert response.status_code == 200
    assert '"type": "error"' in response.text
    assert "Upstream timeout" in response.text


def test_generate_images_endpoint(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.post(
        "/api/images/generate",
        json={"provider": "openai", "prompt": "Paint a mountain"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["provider"] == "openai"
    assert data["images"][0]["b64_json"] == "ZmFrZQ=="


def test_generate_images_rejects_unsupported_provider(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.post(
        "/api/images/generate",
        json={"provider": "anthropic", "prompt": "Paint a mountain"},
    )
    assert response.status_code == 400
    assert "does not support image generation" in response.json()["detail"]


def test_generate_images_maps_provider_errors(tmp_path: Path) -> None:
    client = _client(tmp_path)
    response = client.post(
        "/api/images/generate",
        json={"provider": "openai", "prompt": "explode"},
    )
    assert response.status_code == 502
    assert response.json()["detail"] == "Something went wrong"
