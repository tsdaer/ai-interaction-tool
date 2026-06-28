import type {
  AppSettingsUpdate,
  ChatChunk,
  ChatRequest,
  ImageRequest,
  ImageResponse,
  ProviderCapability,
  PublicAppSettings,
} from "./types";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) {
        detail = payload.detail;
      }
    } catch {
      // Ignore JSON parsing issues and keep the fallback message.
    }
    throw new ApiError(detail);
  }
  return (await response.json()) as T;
}

export async function getSettings(): Promise<PublicAppSettings> {
  const response = await fetch(`${API_BASE_URL}/api/settings`);
  return parseResponse<PublicAppSettings>(response);
}

export async function updateSettings(
  payload: AppSettingsUpdate,
): Promise<PublicAppSettings> {
  const response = await fetch(`${API_BASE_URL}/api/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<PublicAppSettings>(response);
}

export async function getCapabilities(): Promise<ProviderCapability[]> {
  const response = await fetch(`${API_BASE_URL}/api/providers/capabilities`);
  return parseResponse<ProviderCapability[]>(response);
}

export async function generateImages(
  payload: ImageRequest,
): Promise<ImageResponse> {
  const response = await fetch(`${API_BASE_URL}/api/images/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<ImageResponse>(response);
}

export async function streamChat(
  payload: ChatRequest,
  options: {
    signal?: AbortSignal;
    onChunk: (chunk: ChatChunk) => void;
  },
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: options.signal,
  });
  if (!response.ok) {
    await parseResponse(response);
  }
  if (!response.body) {
    throw new ApiError("Streaming response body is not available.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const segments = buffer.split("\n\n");
    buffer = segments.pop() ?? "";

    for (const segment of segments) {
      for (const line of segment.split("\n")) {
        if (!line.startsWith("data: ")) {
          continue;
        }
        const chunk = JSON.parse(line.slice(6)) as ChatChunk;
        options.onChunk(chunk);
        if (chunk.type === "error") {
          throw new ApiError(chunk.error ?? "Streaming request failed.");
        }
      }
    }

    if (done) {
      break;
    }
  }
}
