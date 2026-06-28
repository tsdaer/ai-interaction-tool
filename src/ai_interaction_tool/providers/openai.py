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
    ImageRequest,
    ImageResult,
    ProviderCapability,
    ProviderName,
)


class OpenAIProvider(BaseProvider):
    capability = ProviderCapability(
        provider=ProviderName.OPENAI,
        display_name="OpenAI",
        supports_chat=True,
        supports_images=True,
        supports_streaming=True,
        default_base_url="https://api.openai.com/v1",
        default_chat_model="gpt-4.1-mini",
        default_image_model="gpt-image-1",
    )

    async def stream_chat(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        self.require_api_key()
        messages = [
            {"role": message.role, "content": message.content}
            for message in request.messages
        ]
        if request.system_prompt:
            messages.insert(0, {"role": "system", "content": request.system_prompt})

        payload = {
            "model": request.model or self.config.chat_model,
            "messages": messages,
            "temperature": request.temperature,
            "stream": True,
        }
        headers = {"Authorization": f"Bearer {self.config.api_key}"}

        try:
            async with self.create_async_client() as client:
                async with client.stream(
                    "POST",
                    f"{self.config.base_url.rstrip('/')}/chat/completions",
                    json=payload,
                    headers=headers,
                ) as response:
                    await _raise_provider_error(response)
                    async for line in response.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        data = line.removeprefix("data: ").strip()
                        if data == "[DONE]":
                            yield ChatChunk(type="done")
                            return
                        try:
                            chunk = json.loads(data)
                        except json.JSONDecodeError:
                            continue
                        content = (
                            chunk.get("choices", [{}])[0]
                            .get("delta", {})
                            .get("content", "")
                        )
                        if content:
                            yield ChatChunk(content=content)
        except httpx.HTTPError as exc:
            raise ProviderError("Provider request failed due to a network error.") from exc
        yield ChatChunk(type="done")

    async def generate_images(self, request: ImageRequest) -> list[ImageResult]:
        self.require_api_key()
        payload = {
            "model": request.model or self.config.image_model,
            "prompt": request.prompt,
            "size": request.size,
            "n": request.count,
        }
        headers = {"Authorization": f"Bearer {self.config.api_key}"}

        try:
            async with self.create_async_client() as client:
                response = await client.post(
                    f"{self.config.base_url.rstrip('/')}/images/generations",
                    json=payload,
                    headers=headers,
                )
                await _raise_provider_error(response)
        except httpx.HTTPError as exc:
            raise ProviderError("Provider request failed due to a network error.") from exc

        data = response.json().get("data", [])
        return [
            ImageResult(
                url=item.get("url"),
                b64_json=item.get("b64_json"),
                revised_prompt=item.get("revised_prompt"),
            )
            for item in data
        ]


async def _raise_provider_error(response: httpx.Response) -> None:
    if response.is_success:
        return
    detail = response_error_detail(response)
    raise ProviderError(f"Provider request failed with {response.status_code}: {detail}")
