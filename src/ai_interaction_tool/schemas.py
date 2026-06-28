from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator


class ProviderName(StrEnum):
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    GEMINI = "gemini"


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"] = "user"
    content: str = Field(min_length=1)


class ProviderConfig(BaseModel):
    provider: ProviderName
    api_key: str = ""
    base_url: str = ""
    proxy_url: str = ""
    chat_model: str = ""
    image_model: str = ""
    timeout_seconds: float = Field(default=60, ge=1, le=300)


class ProviderConfigUpdate(BaseModel):
    api_key: str | None = None
    base_url: str | None = None
    proxy_url: str | None = None
    chat_model: str | None = None
    image_model: str | None = None
    timeout_seconds: float | None = Field(default=None, ge=1, le=300)


class PublicProviderConfig(BaseModel):
    provider: ProviderName
    api_key_set: bool = False
    base_url: str = ""
    proxy_url: str = ""
    chat_model: str = ""
    image_model: str = ""
    timeout_seconds: float = Field(default=60, ge=1, le=300)


class AppSettings(BaseModel):
    chat_provider: ProviderName = ProviderName.OPENAI
    image_provider: ProviderName = ProviderName.OPENAI
    providers: dict[ProviderName, ProviderConfig] = Field(default_factory=dict)

    @field_validator("providers")
    @classmethod
    def ensure_known_providers(
        cls, providers: dict[ProviderName, ProviderConfig]
    ) -> dict[ProviderName, ProviderConfig]:
        for name, config in providers.items():
            config.provider = name
        return providers


class AppSettingsUpdate(BaseModel):
    chat_provider: ProviderName
    image_provider: ProviderName
    providers: dict[ProviderName, ProviderConfigUpdate]


class PublicAppSettings(BaseModel):
    chat_provider: ProviderName
    image_provider: ProviderName
    providers: dict[ProviderName, PublicProviderConfig]


class ProviderCapability(BaseModel):
    provider: ProviderName
    display_name: str
    supports_chat: bool
    supports_images: bool
    supports_streaming: bool
    default_base_url: str
    default_chat_model: str = ""
    default_image_model: str = ""
    required_fields: list[str] = Field(default_factory=lambda: ["api_key"])


class ChatRequest(BaseModel):
    provider: ProviderName | None = None
    model: str | None = None
    messages: list[ChatMessage] = Field(min_length=1)
    system_prompt: str | None = None
    temperature: float = Field(default=0.7, ge=0, le=2)


class ChatChunk(BaseModel):
    type: Literal["chunk", "done", "error"] = "chunk"
    content: str = ""
    error: str | None = None


class ImageRequest(BaseModel):
    provider: ProviderName | None = None
    model: str | None = None
    prompt: str = Field(min_length=1)
    size: str = "1024x1024"
    count: int = Field(default=1, ge=1, le=4)


class ImageResult(BaseModel):
    url: HttpUrl | None = None
    b64_json: str | None = None
    mime_type: str = "image/png"
    revised_prompt: str | None = None


class ImageResponse(BaseModel):
    provider: ProviderName
    model: str
    images: list[ImageResult]
