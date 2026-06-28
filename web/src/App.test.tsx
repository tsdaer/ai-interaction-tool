import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const settingsPayload = {
  chat_provider: "openai",
  image_provider: "openai",
  providers: {
    openai: {
      provider: "openai",
      api_key_set: true,
      base_url: "https://api.openai.com/v1",
      proxy_url: "",
      chat_model: "gpt-4.1-mini",
      image_model: "gpt-image-1",
      timeout_seconds: 60,
    },
    anthropic: {
      provider: "anthropic",
      api_key_set: false,
      base_url: "https://api.anthropic.com/v1",
      proxy_url: "",
      chat_model: "claude-sonnet-4-5",
      image_model: "",
      timeout_seconds: 60,
    },
    gemini: {
      provider: "gemini",
      api_key_set: true,
      base_url: "https://generativelanguage.googleapis.com/v1beta",
      proxy_url: "",
      chat_model: "gemini-2.5-flash",
      image_model: "gemini-2.5-flash-image-preview",
      timeout_seconds: 60,
    },
  },
};

const capabilitiesPayload = [
  {
    provider: "openai",
    display_name: "OpenAI",
    supports_chat: true,
    supports_images: true,
    supports_streaming: true,
    default_base_url: "https://api.openai.com/v1",
    default_chat_model: "gpt-4.1-mini",
    default_image_model: "gpt-image-1",
    required_fields: ["api_key"],
  },
  {
    provider: "anthropic",
    display_name: "Anthropic",
    supports_chat: true,
    supports_images: false,
    supports_streaming: true,
    default_base_url: "https://api.anthropic.com/v1",
    default_chat_model: "claude-sonnet-4-5",
    default_image_model: "",
    required_fields: ["api_key"],
  },
  {
    provider: "gemini",
    display_name: "Google Gemini",
    supports_chat: true,
    supports_images: true,
    supports_streaming: true,
    default_base_url: "https://generativelanguage.googleapis.com/v1beta",
    default_chat_model: "gemini-2.5-flash",
    default_image_model: "gemini-2.5-flash-image-preview",
    required_fields: ["api_key"],
  },
];

function renderAppWithFuture(initialPath = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function streamResponse(chunks: string[]) {
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(new TextEncoder().encode(chunk));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/api/settings") && (!init || !init.method || init.method === "GET")) {
        return new Response(JSON.stringify(settingsPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/providers/capabilities")) {
        return new Response(JSON.stringify(capabilitiesPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/settings") && init?.method === "PUT") {
        return new Response(JSON.stringify(settingsPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/chat/stream")) {
        return streamResponse([
          'data: {"type":"chunk","content":"你好","error":null}\n\n',
          'data: {"type":"chunk","content":"，世界","error":null}\n\n',
          'data: {"type":"done","content":"","error":null}\n\n',
        ]);
      }

      if (url.endsWith("/api/images/generate")) {
        return new Response(
          JSON.stringify({
            provider: "openai",
            model: "gpt-image-1",
            images: [
              {
                b64_json: "ZmFrZQ==",
                mime_type: "image/png",
                revised_prompt: "A neon city",
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }

      return new Response("Not found", { status: 404 });
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves settings", async () => {
    renderAppWithFuture("/settings");
    const user = userEvent.setup();
    const input = await screen.findByLabelText("openai-api-key");
    const proxyInput = await screen.findByLabelText("openai-proxy-url");
    await user.type(input, "new-key");
    await user.type(proxyInput, "http://127.0.0.1:7890");
    await user.click(screen.getByRole("button", { name: "保存设置" }));

    await screen.findByText("设置已保存到本地服务配置文件。");
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/settings"),
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining("\"proxy_url\":\"http://127.0.0.1:7890\""),
        }),
      );
    });
  });

  it("renders streamed chat output", async () => {
    renderAppWithFuture("/");
    const user = userEvent.setup();
    await user.type(await screen.findByPlaceholderText("输入消息并发送到当前 provider"), "你好");
    await user.click(screen.getByRole("button", { name: "发送" }));

    await screen.findByText("你好，世界");
  });

  it("renders generated image history", async () => {
    renderAppWithFuture("/images");
    const user = userEvent.setup();
    await user.type(
      await screen.findByPlaceholderText("例如：一张带雾气的赛博朋克雨夜街景，电影感光影"),
      "A neon city",
    );
    await user.click(screen.getByRole("button", { name: "生成图片" }));

    await screen.findByText("A neon city");
    expect(screen.getByRole("img", { name: "A neon city" })).toBeInTheDocument();
  });

  it("updates image form when switching provider", async () => {
    renderAppWithFuture("/images");
    const user = userEvent.setup();
    const providerSelect = await screen.findByDisplayValue("OpenAI");
    await user.selectOptions(providerSelect, "anthropic");

    expect(
      screen.getByText("当前 provider 暂未启用绘图能力，请切换到 OpenAI 或 Gemini。"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("输入绘图模型名"),
    ).toHaveDisplayValue("");
  });
});
