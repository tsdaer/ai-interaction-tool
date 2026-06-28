from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from platformdirs import user_config_dir

from ai_interaction_tool.schemas import (
    AppSettings,
    AppSettingsUpdate,
    ProviderConfig,
    ProviderName,
    PublicAppSettings,
    PublicProviderConfig,
)


DEFAULT_PROVIDERS: dict[ProviderName, ProviderConfig] = {
    ProviderName.OPENAI: ProviderConfig(
        provider=ProviderName.OPENAI,
        base_url="https://api.openai.com/v1",
        chat_model="gpt-4.1-mini",
        image_model="gpt-image-1",
    ),
    ProviderName.ANTHROPIC: ProviderConfig(
        provider=ProviderName.ANTHROPIC,
        base_url="https://api.anthropic.com/v1",
        chat_model="claude-sonnet-4-5",
    ),
    ProviderName.GEMINI: ProviderConfig(
        provider=ProviderName.GEMINI,
        base_url="https://generativelanguage.googleapis.com/v1beta",
        chat_model="gemini-2.5-flash",
        image_model="gemini-2.5-flash-image-preview",
    ),
}


def default_settings() -> AppSettings:
    return AppSettings(providers={name: config.model_copy() for name, config in DEFAULT_PROVIDERS.items()})


def get_settings_path() -> Path:
    override = os.getenv("AI_INTERACTION_TOOL_CONFIG_FILE")
    if override:
        return Path(override)
    return Path(user_config_dir("ai-interaction-tool", "tsdaer")) / "settings.json"


class SettingsStore:
    def __init__(self, path: Path | None = None) -> None:
        self.path = path or get_settings_path()

    def load(self) -> AppSettings:
        settings = default_settings()
        if not self.path.exists():
            return settings

        raw = json.loads(self.path.read_text(encoding="utf-8"))
        stored = AppSettings.model_validate(raw)
        for name, config in stored.providers.items():
            settings.providers[name] = config
        settings.chat_provider = stored.chat_provider
        settings.image_provider = stored.image_provider
        return settings

    def save(self, settings: AppSettings) -> AppSettings:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = settings.model_dump(mode="json")
        self.path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        return settings

    def update(self, incoming: AppSettingsUpdate) -> AppSettings:
        settings = self.load()
        settings.chat_provider = incoming.chat_provider
        settings.image_provider = incoming.image_provider

        for name, update in incoming.providers.items():
            current = settings.providers.get(name, DEFAULT_PROVIDERS[name]).model_copy()
            changes: dict[str, Any] = update.model_dump(exclude_none=True)
            for field, value in changes.items():
                setattr(current, field, value)
            current.provider = name
            settings.providers[name] = current

        return self.save(settings)


def to_public_settings(settings: AppSettings) -> PublicAppSettings:
    providers = {
        name: PublicProviderConfig(
            provider=name,
            api_key_set=bool(config.api_key),
            base_url=config.base_url,
            proxy_url=config.proxy_url,
            chat_model=config.chat_model,
            image_model=config.image_model,
            timeout_seconds=config.timeout_seconds,
        )
        for name, config in settings.providers.items()
    }
    return PublicAppSettings(
        chat_provider=settings.chat_provider,
        image_provider=settings.image_provider,
        providers=providers,
    )
