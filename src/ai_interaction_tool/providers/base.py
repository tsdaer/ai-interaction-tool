from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
import json

import httpx

from ai_interaction_tool.schemas import (
    ChatChunk,
    ChatRequest,
    ImageRequest,
    ImageResult,
    ProviderCapability,
    ProviderConfig,
)


class ProviderError(RuntimeError):
    pass


class UnsupportedCapabilityError(ProviderError):
    pass


class BaseProvider(ABC):
    capability: ProviderCapability

    def __init__(self, config: ProviderConfig) -> None:
        self.config = config

    def require_api_key(self) -> None:
        if not self.config.api_key:
            raise ProviderError("API key is not configured for this provider.")

    @abstractmethod
    async def stream_chat(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        raise NotImplementedError

    async def generate_images(self, request: ImageRequest) -> list[ImageResult]:
        raise UnsupportedCapabilityError("This provider does not support image generation yet.")

    def create_async_client(self) -> httpx.AsyncClient:
        options: dict[str, object] = {"timeout": self.config.timeout_seconds}
        proxy_url = self.config.proxy_url.strip()
        if proxy_url:
            options["proxy"] = proxy_url
        return httpx.AsyncClient(**options)


def response_error_detail(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except json.JSONDecodeError:
        return response.text

    detail = _message_from_payload(payload)
    return detail or response.text


def _message_from_payload(payload: object) -> str | None:
    if isinstance(payload, str):
        return payload
    if not isinstance(payload, dict):
        return None

    error = payload.get("error")
    if isinstance(error, str) and error:
        return error
    if isinstance(error, dict):
        message = error.get("message")
        if isinstance(message, str) and message:
            return message

    for key in ("message", "detail"):
        value = payload.get(key)
        if isinstance(value, str) and value:
            return value

    return None
