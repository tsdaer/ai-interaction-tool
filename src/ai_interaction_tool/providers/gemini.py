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


class GeminiProvider(BaseProvider):
    capability = ProviderCapability(
        provider=ProviderName.GEMINI,
        display_name="Google Gemini",
        supports_chat=True,
        supports_images=True,
        supports_streaming=True,
        default_base_url="https://generativelanguage.googleapis.com/v1beta",
        default_chat_model="gemini-2.5-flash",
        default_image_model="gemini-2.5-flash-image-preview",
    )

    async def stream_chat(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        self.require_api_key()
        model = request.model or self.config.chat_model
        url = (
            f"{self.config.base_url.rstrip('/')}/models/{model}:streamGenerateContent"
            f"?key={self.config.api_key}"
        )
        payload = _gemini_payload(request)

        try:
            async with self.create_async_client() as client:
                async with client.stream("POST", url, json=payload) as response:
                    await _raise_provider_error(response)
                    async for line in response.aiter_lines():
                        text = _extract_stream_line_text(line)
                        if text:
                            yield ChatChunk(content=text)
        except httpx.HTTPError as exc:
            raise ProviderError("Provider request failed due to a network error.") from exc
        yield ChatChunk(type="done")

    async def generate_images(self, request: ImageRequest) -> list[ImageResult]:
        self.require_api_key()
        model = request.model or self.config.image_model
        url = (
            f"{self.config.base_url.rstrip('/')}/models/{model}:generateContent"
            f"?key={self.config.api_key}"
        )
        payload = {
            "contents": [{"parts": [{"text": request.prompt}]}],
            "generationConfig": {
                "responseModalities": ["TEXT", "IMAGE"],
                "candidateCount": request.count,
            },
        }

        try:
            async with self.create_async_client() as client:
                response = await client.post(url, json=payload)
                await _raise_provider_error(response)
        except httpx.HTTPError as exc:
            raise ProviderError("Provider request failed due to a network error.") from exc

        results: list[ImageResult] = []
        for candidate in response.json().get("candidates", []):
            for part in candidate.get("content", {}).get("parts", []):
                inline_data = part.get("inlineData") or part.get("inline_data")
                if inline_data:
                    results.append(
                        ImageResult(
                            b64_json=inline_data.get("data"),
                            mime_type=inline_data.get("mimeType")
                            or inline_data.get("mime_type")
                            or "image/png",
                        )
                    )
        return results


def _gemini_payload(request: ChatRequest) -> dict[str, object]:
    contents = []
    for message in request.messages:
        if message.role == "system":
            continue
        role = "model" if message.role == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": message.content}]})

    payload: dict[str, object] = {
        "contents": contents,
        "generationConfig": {"temperature": request.temperature},
    }
    system_prompt = request.system_prompt or _first_system_message(request)
    if system_prompt:
        payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}
    return payload


def _first_system_message(request: ChatRequest) -> str | None:
    for message in request.messages:
        if message.role == "system":
            return message.content
    return None


def _extract_stream_line_text(line: str) -> str:
    line = line.strip().rstrip(",")
    if not line or line in {"[", "]"}:
        return ""
    try:
        event = json.loads(line)
    except json.JSONDecodeError:
        return ""

    parts = (
        event.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [])
    )
    return "".join(part.get("text", "") for part in parts)


async def _raise_provider_error(response: httpx.Response) -> None:
    if response.is_success:
        return
    detail = response_error_detail(response)
    raise ProviderError(f"Provider request failed with {response.status_code}: {detail}")
