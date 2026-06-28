import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCapabilities, getSettings, updateSettings } from "../api";
import type {
  AppSettingsUpdate,
  ProviderCapability,
  ProviderName,
  PublicAppSettings,
} from "../types";

type ProviderDraft = {
  api_key: string;
  clear_api_key: boolean;
  base_url: string;
  proxy_url: string;
  chat_model: string;
  image_model: string;
  timeout_seconds: number;
};

type DraftState = {
  chat_provider: ProviderName;
  image_provider: ProviderName;
  providers: Record<ProviderName, ProviderDraft>;
};

function toDraft(settings: PublicAppSettings): DraftState {
  return {
    chat_provider: settings.chat_provider,
    image_provider: settings.image_provider,
    providers: {
      openai: {
        api_key: "",
        clear_api_key: false,
        base_url: settings.providers.openai.base_url,
        proxy_url: settings.providers.openai.proxy_url,
        chat_model: settings.providers.openai.chat_model,
        image_model: settings.providers.openai.image_model,
        timeout_seconds: settings.providers.openai.timeout_seconds,
      },
      anthropic: {
        api_key: "",
        clear_api_key: false,
        base_url: settings.providers.anthropic.base_url,
        proxy_url: settings.providers.anthropic.proxy_url,
        chat_model: settings.providers.anthropic.chat_model,
        image_model: settings.providers.anthropic.image_model,
        timeout_seconds: settings.providers.anthropic.timeout_seconds,
      },
      gemini: {
        api_key: "",
        clear_api_key: false,
        base_url: settings.providers.gemini.base_url,
        proxy_url: settings.providers.gemini.proxy_url,
        chat_model: settings.providers.gemini.chat_model,
        image_model: settings.providers.gemini.image_model,
        timeout_seconds: settings.providers.gemini.timeout_seconds,
      },
    },
  };
}

function buildPayload(draft: DraftState): AppSettingsUpdate {
  return {
    chat_provider: draft.chat_provider,
    image_provider: draft.image_provider,
    providers: {
      openai: serializeProviderDraft(draft.providers.openai),
      anthropic: serializeProviderDraft(draft.providers.anthropic),
      gemini: serializeProviderDraft(draft.providers.gemini),
    },
  };
}

function serializeProviderDraft(draft: ProviderDraft) {
  const payload = {
    base_url: draft.base_url,
    proxy_url: draft.proxy_url,
    chat_model: draft.chat_model,
    image_model: draft.image_model,
    timeout_seconds: draft.timeout_seconds,
  } as Record<string, string | number>;

  if (draft.api_key.trim()) {
    payload.api_key = draft.api_key.trim();
  } else if (draft.clear_api_key) {
    payload.api_key = "";
  }

  return payload;
}

function capabilityText(capability?: ProviderCapability) {
  if (!capability) {
    return "";
  }
  return `${capability.supports_chat ? "聊天" : ""}${
    capability.supports_chat && capability.supports_images ? " / " : ""
  }${capability.supports_images ? "绘图" : ""}`;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const capabilitiesQuery = useQuery({
    queryKey: ["capabilities"],
    queryFn: getCapabilities,
  });
  const [draft, setDraft] = useState<DraftState | null>(null);

  useEffect(() => {
    if (settingsQuery.data) {
      setDraft(toDraft(settingsQuery.data));
    }
  }, [settingsQuery.data]);

  const mutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: (settings) => {
      queryClient.setQueryData(["settings"], settings);
      setDraft(toDraft(settings));
    },
  });

  if (!draft || !settingsQuery.data) {
    return (
      <section className="panel">
        <p>正在加载设置...</p>
      </section>
    );
  }

  const capabilityMap = new Map(
    (capabilitiesQuery.data ?? []).map((item) => [item.provider, item]),
  );

  function updateDraftProvider(
    provider: ProviderName,
    field: keyof ProviderDraft,
    value: string | number | boolean,
  ) {
    setDraft((current) => {
      if (!current) {
        return current;
      }
      return {
        ...current,
        providers: {
          ...current.providers,
          [provider]: {
            ...current.providers[provider],
            [field]: value,
          },
        },
      };
    });
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(buildPayload(draft));
  }

  return (
    <section className="panel panel-primary">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Settings</p>
          <h3>本地 Provider 配置</h3>
        </div>
      </div>

      <form className="stack" onSubmit={onSubmit}>
        <div className="field-row">
          <label className="field">
            <span>默认聊天 Provider</span>
            <select
              value={draft.chat_provider}
              onChange={(event) =>
                setDraft((current) =>
                  current
                    ? {
                        ...current,
                        chat_provider: event.target.value as ProviderName,
                      }
                    : current,
                )
              }
            >
              {(["openai", "anthropic", "gemini"] as ProviderName[]).map(
                (provider) => (
                  <option key={provider} value={provider}>
                    {capabilityMap.get(provider)?.display_name ?? provider}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="field">
            <span>默认绘图 Provider</span>
            <select
              value={draft.image_provider}
              onChange={(event) =>
                setDraft((current) =>
                  current
                    ? {
                        ...current,
                        image_provider: event.target.value as ProviderName,
                      }
                    : current,
                )
              }
            >
              {(["openai", "anthropic", "gemini"] as ProviderName[]).map(
                (provider) => (
                  <option key={provider} value={provider}>
                    {capabilityMap.get(provider)?.display_name ?? provider}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        {(["openai", "anthropic", "gemini"] as ProviderName[]).map((provider) => {
          const item = draft.providers[provider];
          const capability = capabilityMap.get(provider);
          const currentConfig = settingsQuery.data.providers[provider];
          return (
            <section key={provider} className="provider-card">
              <div className="panel-header">
                <div>
                  <h4>{capability?.display_name ?? provider}</h4>
                  <p className="provider-meta">{capabilityText(capability)}</p>
                </div>
                <span className="status-pill">
                  {currentConfig.api_key_set ? "已保存密钥" : "未配置密钥"}
                </span>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>API Key</span>
                  <input
                    aria-label={`${provider}-api-key`}
                    type="password"
                    value={item.api_key}
                    onChange={(event) =>
                      updateDraftProvider(provider, "api_key", event.target.value)
                    }
                    placeholder={
                      currentConfig.api_key_set ? "已保存，留空则保持不变" : "输入新的 API Key"
                    }
                  />
                </label>

                <label className="field checkbox-field">
                  <span>清空已保存密钥</span>
                  <input
                    type="checkbox"
                    checked={item.clear_api_key}
                    onChange={(event) =>
                      updateDraftProvider(
                        provider,
                        "clear_api_key",
                        event.target.checked,
                      )
                    }
                  />
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Base URL</span>
                  <input
                    value={item.base_url}
                    onChange={(event) =>
                      updateDraftProvider(provider, "base_url", event.target.value)
                    }
                  />
                </label>

                <label className="field">
                  <span>Proxy URL</span>
                  <input
                    aria-label={`${provider}-proxy-url`}
                    value={item.proxy_url}
                    onChange={(event) =>
                      updateDraftProvider(provider, "proxy_url", event.target.value)
                    }
                    placeholder="留空直连，例如：http://127.0.0.1:7890"
                  />
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Timeout (seconds)</span>
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={item.timeout_seconds}
                    onChange={(event) =>
                      updateDraftProvider(
                        provider,
                        "timeout_seconds",
                        Number(event.target.value),
                      )
                    }
                  />
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>聊天模型</span>
                  <input
                    value={item.chat_model}
                    onChange={(event) =>
                      updateDraftProvider(provider, "chat_model", event.target.value)
                    }
                  />
                </label>

                <label className="field">
                  <span>绘图模型</span>
                  <input
                    value={item.image_model}
                    onChange={(event) =>
                      updateDraftProvider(provider, "image_model", event.target.value)
                    }
                  />
                </label>
              </div>
            </section>
          );
        })}

        <div className="button-row">
          <button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "保存中..." : "保存设置"}
          </button>
          {mutation.isSuccess ? (
            <p className="success-text">设置已保存到本地服务配置文件。</p>
          ) : null}
          {mutation.error ? (
            <p className="error-text">
              {mutation.error instanceof Error
                ? mutation.error.message
                : "保存失败"}
            </p>
          ) : null}
        </div>
      </form>
    </section>
  );
}
