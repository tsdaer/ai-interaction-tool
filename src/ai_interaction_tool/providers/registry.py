from __future__ import annotations

from ai_interaction_tool.providers.anthropic import AnthropicProvider
from ai_interaction_tool.providers.base import BaseProvider
from ai_interaction_tool.providers.gemini import GeminiProvider
from ai_interaction_tool.providers.openai import OpenAIProvider
from ai_interaction_tool.schemas import ProviderCapability, ProviderConfig, ProviderName


PROVIDER_CLASSES: dict[ProviderName, type[BaseProvider]] = {
    ProviderName.OPENAI: OpenAIProvider,
    ProviderName.ANTHROPIC: AnthropicProvider,
    ProviderName.GEMINI: GeminiProvider,
}


def create_provider(config: ProviderConfig) -> BaseProvider:
    return PROVIDER_CLASSES[config.provider](config)


def capabilities() -> list[ProviderCapability]:
    return [provider.capability for provider in PROVIDER_CLASSES.values()]
