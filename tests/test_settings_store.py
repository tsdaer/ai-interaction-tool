from __future__ import annotations

from pathlib import Path

from ai_interaction_tool.schemas import AppSettingsUpdate, ProviderConfigUpdate, ProviderName
from ai_interaction_tool.settings_store import SettingsStore, default_settings, to_public_settings


def test_default_settings_include_all_providers() -> None:
    settings = default_settings()

    assert settings.chat_provider == ProviderName.OPENAI
    assert settings.image_provider == ProviderName.OPENAI
    assert set(settings.providers) == {
        ProviderName.OPENAI,
        ProviderName.ANTHROPIC,
        ProviderName.GEMINI,
    }


def test_settings_store_persists_updates(tmp_path: Path) -> None:
    store = SettingsStore(tmp_path / "settings.json")
    update = AppSettingsUpdate(
        chat_provider=ProviderName.GEMINI,
        image_provider=ProviderName.OPENAI,
        providers={
            ProviderName.GEMINI: ProviderConfigUpdate(
                api_key="gemini-secret",
                chat_model="gemini-test",
                proxy_url="http://127.0.0.1:7890",
            ),
            ProviderName.OPENAI: ProviderConfigUpdate(image_model="gpt-image-1"),
        },
    )

    saved = store.update(update)
    reloaded = store.load()
    public = to_public_settings(reloaded)

    assert saved.chat_provider == ProviderName.GEMINI
    assert reloaded.providers[ProviderName.GEMINI].api_key == "gemini-secret"
    assert reloaded.providers[ProviderName.GEMINI].proxy_url == "http://127.0.0.1:7890"
    assert public.providers[ProviderName.GEMINI].api_key_set is True
    assert public.providers[ProviderName.GEMINI].proxy_url == "http://127.0.0.1:7890"
    assert public.providers[ProviderName.GEMINI].chat_model == "gemini-test"
