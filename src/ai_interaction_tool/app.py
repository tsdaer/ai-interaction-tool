from __future__ import annotations

import json
from collections.abc import AsyncIterator, Callable

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from ai_interaction_tool.providers import (
    ProviderError,
    UnsupportedCapabilityError,
    capabilities,
    create_provider,
)
from ai_interaction_tool.schemas import (
    AppSettings,
    AppSettingsUpdate,
    ChatChunk,
    ChatRequest,
    ImageRequest,
    ImageResponse,
    ProviderConfig,
    ProviderName,
)
from ai_interaction_tool.settings_store import SettingsStore, to_public_settings

ProviderFactory = Callable[[ProviderConfig], object]


def create_app(
    store: SettingsStore | None = None,
    provider_factory: ProviderFactory = create_provider,
) -> FastAPI:
    settings_store = store or SettingsStore()
    app = FastAPI(title="AI Interaction Tool API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/settings")
    async def get_settings():
        return to_public_settings(settings_store.load())

    @app.put("/api/settings")
    async def put_settings(update: AppSettingsUpdate):
        return to_public_settings(settings_store.update(update))

    @app.get("/api/providers/capabilities")
    async def get_capabilities():
        return capabilities()

    @app.post("/api/chat/stream")
    async def chat_stream(request: ChatRequest):
        settings = settings_store.load()
        provider_name = request.provider or settings.chat_provider
        provider = _provider_for(settings, provider_name, provider_factory)

        async def events() -> AsyncIterator[str]:
            try:
                async for chunk in provider.stream_chat(request):  # type: ignore[attr-defined]
                    yield _sse(chunk)
            except ProviderError as exc:
                yield _sse(ChatChunk(type="error", error=_safe_error(exc)))

        return StreamingResponse(events(), media_type="text/event-stream")

    @app.post("/api/images/generate")
    async def generate_images(request: ImageRequest):
        settings = settings_store.load()
        provider_name = request.provider or settings.image_provider
        provider = _provider_for(settings, provider_name, provider_factory)
        model = request.model or provider.config.image_model  # type: ignore[attr-defined]
        try:
            images = await provider.generate_images(request)  # type: ignore[attr-defined]
        except UnsupportedCapabilityError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except ProviderError as exc:
            raise HTTPException(status_code=502, detail=_safe_error(exc)) from exc
        return ImageResponse(provider=provider_name, model=model, images=images)

    return app


def _provider_for(
    settings: AppSettings,
    provider_name: ProviderName,
    provider_factory: ProviderFactory,
):
    config = settings.providers.get(provider_name)
    if config is None:
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider_name}")
    return provider_factory(config)


def _sse(chunk: ChatChunk) -> str:
    return f"data: {json.dumps(chunk.model_dump(), ensure_ascii=False)}\n\n"


def _safe_error(error: Exception) -> str:
    return str(error).replace("\n", " ")


app = create_app()
