export type ProviderName = "openai" | "anthropic" | "gemini";

export interface PublicProviderConfig {
  provider: ProviderName;
  api_key_set: boolean;
  base_url: string;
  proxy_url: string;
  chat_model: string;
  image_model: string;
  timeout_seconds: number;
}

export interface PublicAppSettings {
  chat_provider: ProviderName;
  image_provider: ProviderName;
  providers: Record<ProviderName, PublicProviderConfig>;
}

export interface ProviderConfigUpdate {
  api_key?: string;
  base_url?: string;
  proxy_url?: string;
  chat_model?: string;
  image_model?: string;
  timeout_seconds?: number;
}

export interface AppSettingsUpdate {
  chat_provider: ProviderName;
  image_provider: ProviderName;
  providers: Partial<Record<ProviderName, ProviderConfigUpdate>>;
}

export interface ProviderCapability {
  provider: ProviderName;
  display_name: string;
  supports_chat: boolean;
  supports_images: boolean;
  supports_streaming: boolean;
  default_base_url: string;
  default_chat_model: string;
  default_image_model: string;
  required_fields: string[];
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  provider?: ProviderName;
  model?: string;
  messages: ChatMessage[];
  system_prompt?: string;
  temperature: number;
}

export interface ChatChunk {
  type: "chunk" | "done" | "error";
  content: string;
  error?: string | null;
}

export interface ImageRequest {
  provider?: ProviderName;
  model?: string;
  prompt: string;
  size: string;
  count: number;
}

export interface ImageResult {
  url?: string | null;
  b64_json?: string | null;
  mime_type: string;
  revised_prompt?: string | null;
}

export interface ImageResponse {
  provider: ProviderName;
  model: string;
  images: ImageResult[];
}
