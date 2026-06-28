import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { generateImages, getCapabilities, getSettings } from "../api";
import type { ImageResponse, ProviderName } from "../types";

const sizeOptions = ["1024x1024", "1536x1024", "1024x1536"];

export default function ImagesPage() {
  const settingsQuery = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const capabilitiesQuery = useQuery({
    queryKey: ["capabilities"],
    queryFn: getCapabilities,
  });

  const [provider, setProvider] = useState<ProviderName>("openai");
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState(sizeOptions[0]);
  const [count, setCount] = useState(1);
  const [history, setHistory] = useState<ImageResponse[]>([]);

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }
    const defaultProvider = settingsQuery.data.image_provider;
    setProvider(defaultProvider);
    setModel(settingsQuery.data.providers[defaultProvider].image_model);
  }, [settingsQuery.data]);

  const capabilityMap = useMemo(() => {
    const map = new Map(capabilitiesQuery.data?.map((item) => [item.provider, item]));
    return map;
  }, [capabilitiesQuery.data]);

  const selectedCapability = capabilityMap.get(provider);
  const imagesEnabled = selectedCapability?.supports_images ?? false;

  const mutation = useMutation({
    mutationFn: generateImages,
    onSuccess: (response) => {
      setHistory((current) => [response, ...current]);
      setPrompt("");
    },
  });

  function updateProvider(nextProvider: ProviderName) {
    setProvider(nextProvider);
    const nextModel = settingsQuery.data?.providers[nextProvider].image_model ?? "";
    setModel(nextModel);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || !imagesEnabled) {
      return;
    }
    mutation.mutate({
      provider,
      model,
      prompt: prompt.trim(),
      size,
      count,
    });
  }

  return (
    <section className="page-grid">
      <div className="panel panel-primary">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Image Studio</p>
            <h3>文生图工作台</h3>
          </div>
          <span className="status-pill">{selectedCapability?.display_name ?? provider}</span>
        </div>

        {!imagesEnabled ? (
          <div className="notice-box">
            当前 provider 暂未启用绘图能力，请切换到 OpenAI 或 Gemini。
          </div>
        ) : null}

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
                      {capabilityMap.get(name)?.display_name ?? name}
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
                placeholder="输入绘图模型名"
              />
            </label>
          </div>

          <label className="field">
            <span>Prompt</span>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={5}
              placeholder="例如：一张带雾气的赛博朋克雨夜街景，电影感光影"
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>尺寸</span>
              <select value={size} onChange={(event) => setSize(event.target.value)}>
                {sizeOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>数量</span>
              <input
                type="number"
                min="1"
                max="4"
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
              />
            </label>
          </div>

          <button type="submit" disabled={mutation.isPending || !imagesEnabled}>
            {mutation.isPending ? "生成中..." : "生成图片"}
          </button>
          {mutation.error ? (
            <p className="error-text">
              {mutation.error instanceof Error
                ? mutation.error.message
                : "绘图请求失败。"}
            </p>
          ) : null}
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Gallery</p>
            <h3>生成历史</h3>
          </div>
        </div>
        <div className="gallery-grid">
          {history.length === 0 ? (
            <div className="empty-state">
              <p>这里会显示最近生成的图片结果。</p>
            </div>
          ) : (
            history.flatMap((entry, entryIndex) =>
              entry.images.map((image, imageIndex) => {
                const src =
                  image.url ||
                  (image.b64_json
                    ? `data:${image.mime_type};base64,${image.b64_json}`
                    : "");
                return (
                  <figure
                    key={`${entry.provider}-${entryIndex}-${imageIndex}`}
                    className="gallery-card"
                  >
                    {src ? <img src={src} alt={image.revised_prompt ?? "AI generated"} /> : null}
                    <figcaption>
                      <strong>{entry.model}</strong>
                      <span>{image.revised_prompt ?? "Generated image"}</span>
                    </figcaption>
                  </figure>
                );
              }),
            )
          )}
        </div>
      </div>
    </section>
  );
}
