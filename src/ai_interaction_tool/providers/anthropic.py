from __future__ import annotations

import json
from collections.abc import AsyncIterator

import httpx

from ai_interaction_tool.providers.base import (
    BaseProvider,
    ProviderError,
    response_error_detail,
)
from ai_interaction_tool.schemas import (
    ChatChunk,
    ChatRequest,
    ProviderCapability,
    ProviderName,
)


class AnthropicProvider(BaseProvider):
    capability = ProviderCapability(
        provider=ProviderName.ANTHROPIC,
        display_name="Anthropic",
        supports_chat=True,
        supports_images=False,
        supports_streaming=True,
        default_base_url="https://api.anthropic.com/v1",
        default_chat_model="claude-sonnet-4-5",
    )

    async def stream_chat(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        self.require_api_key()
        payload = {
            "model": request.model or self.config.chat_model,
            "messages": [
                {"role": message.role, "content": message.content}
                for message in request.messages
                if message.role != "system"
            ],
            "max_tokens": 4096,
            "temperature": request.temperature,
            "stream": True,
        }
        system_prompt = request.system_prompt or _first_system_message(request)
        if system_prompt:
            payload["system"] = system_prompt

        headers = {
            "x-api-key": self.config.api_key,
            "anthropic-version": "2023-06-01",
        }
        try:
            async with self.create_async_client() as client:
                async with client.stream(
                    "POST",
                    f"{self.config.base_url.rstrip('/')}/messages",
                    json=payload,
                    headers=headers,
                ) as response:
                    await _raise_provider_error(response)
                    async for line in response.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        data = line.removeprefix("data: ").strip()
                        try:
                            event = json.loads(data)
                        except json.JSONDecodeError:
                            continue
                        if event.get("type") == "content_block_delta":
                            content = event.get("delta", {}).get("text", "")
                            if content:
                                yield ChatChunk(content=content)
                        elif event.get("type") == "message_stop":
                            yield ChatChunk(type="done")
                            return
        except httpx.HTTPError as exc:
            raise ProviderError("Provider request failed due to a network error.") from exc
        yield ChatChunk(type="done")


def _first_system_message(request: ChatRequest) -> str | None:
    for message in request.messages:
        if message.role == "system":
            return message.content
    return None


async def _raise_provider_error(response: httpx.Response) -> None:
    if response.is_success:
        return
    detail = response_error_detail(response)
    raise ProviderError(f"Provider request failed with {response.status_code}: {detail}")
