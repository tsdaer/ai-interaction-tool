import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCapabilities, getSettings, streamChat, ApiError } from "../api";
import type { ChatMessage, ProviderName } from "../types";

export default function ChatPage() {
  const settingsQuery = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const capabilitiesQuery = useQuery({
    queryKey: ["capabilities"],
    queryFn: getCapabilities,
  });

  const [provider, setProvider] = useState<ProviderName>("openai");
  const [model, setModel] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }
    const defaultProvider = settingsQuery.data.chat_provider;
    setProvider(defaultProvider);
    setModel(settingsQuery.data.providers[defaultProvider].chat_model);
  }, [settingsQuery.data]);

  const capabilityMap = useMemo(() => {
    const map = new Map<ProviderName, string>();
    for (const item of capabilitiesQuery.data ?? []) {
      map.set(item.provider, item.display_name);
    }
    return map;
  }, [capabilitiesQuery.data]);

  function updateProvider(nextProvider: ProviderName) {
    setProvider(nextProvider);
    const nextModel = settingsQuery.data?.providers[nextProvider].chat_model ?? "";
    setModel(nextModel);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || isStreaming) {
      return;
    }

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: draft.trim() },
    ];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    setDraft("");
    setError("");
    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(
        {
          provider,
          model,
          messages: nextMessages,
          system_prompt: systemPrompt || undefined,
          temperature,
        },
        {
          signal: controller.signal,
          onChunk: (chunk) => {
            if (chunk.type === "chunk") {
              setMessages((current) => {
                const copy = [...current];
                const lastIndex = copy.length - 1;
                const last = copy[lastIndex];
                if (!last || last.role !== "assistant") {
                  copy.push({ role: "assistant", content: chunk.content });
                  return copy;
                }
                copy[lastIndex] = {
                  ...last,
                  content: `${last.content}${chunk.content}`,
                };
                return copy;
              });
            }
            if (chunk.type === "error") {
              throw new ApiError(chunk.error ?? "Streaming failed.");
            }
          },
        },
      );
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setError("当前对话已中止。");
      } else {
        setError(
          caught instanceof Error ? caught.message : "聊天请求失败，请稍后再试。",
        );
        setMessages((current) =>
          current.filter(
            (message, index) =>
              index !== current.length - 1 || message.content.trim() !== "",
          ),
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  return (
    <section className="page-grid">
      <div className="panel panel-primary">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Chat</p>
            <h3>流式对话</h3>
          </div>
          <span className="status-pill">
            {capabilityMap.get(provider) ?? provider}
          </span>
        </div>

        <form className="stack" onSubmit={onSubmit}>
          <div className="field-row">
            <label className="field">
              <span>Provider</span>
              <select
                value={provider}
                onChange={(event) =>
                  updateProvider(event.target.value as ProviderName)
                }
              >
                {(["openai", "anthropic", "gemini"] as ProviderName[]).map(
                  (name) => (
                    <option key={name} value={name}>
                      {capabilityMap.get(name) ?? name}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="field">
              <span>Model</span>
              <input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="输入聊天模型名"
              />
            </label>
          </div>

          <label className="field">
            <span>System Prompt</span>
            <textarea
              value={systemPrompt}
              onChange={(event) => setSystemPrompt(event.target.value)}
              rows={3}
              placeholder="可选：设定角色、语气或输出约束"
            />
          </label>

          <label className="field">
            <span>Temperature: {temperature.toFixed(1)}</span>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
            />
          </label>

          <label className="field">
            <span>消息</span>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={4}
              placeholder="输入消息并发送到当前 provider"
            />
          </label>

          <div className="button-row">
            <button type="submit" disabled={isStreaming || !draft.trim()}>
              {isStreaming ? "响应中..." : "发送"}
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={stopStreaming}
              disabled={!isStreaming}
            >
              停止
            </button>
          </div>
          {error ? <p className="error-text">{error}</p> : null}
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Transcript</p>
            <h3>会话记录</h3>
          </div>
        </div>
        <div className="message-list">
          {messages.length === 0 ? (
            <div className="empty-state">
              <p>当前还没有消息，先在左侧发一条试试。</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <article
                key={`${message.role}-${index}`}
                className={`message-card message-${message.role}`}
              >
                <p className="message-role">{message.role}</p>
                <p>{message.content || "..."}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
