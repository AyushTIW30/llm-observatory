import { QueryClient } from "@tanstack/react-query";

export const TOKEN_STORAGE_KEY = "llm-observatory:token";

export interface User {
  id: number;
  email: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface HealthResponse {
  status: string;
  mock_llm: boolean;
}

export interface ReadinessResponse {
  status: string;
  database: boolean;
  redis: boolean;
}

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Attempt {
  seq: number;
  model: string;
  status: "success" | "failed";
  output: string | null;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost: number | null;
  latency_ms: number;
}

export interface Evaluation {
  id: string;
  status: "pending" | "success" | "failed";
  judge_model: string;
  relevance: number | null;
  correctness: number | null;
  completeness: number | null;
  reason: string | null;
  error: string | null;
  cost: number | null;
}

export interface TraceSummary {
  id: string;
  request_id: string;
  kind: "chat" | "compare" | string;
  prompt_preview: string;
  model: string;
  status: "success" | "failed" | string;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost: number | null;
  latency_ms: number;
  is_mock: boolean;
  is_demo: boolean;
  attempt_count: number;
  latest_evaluation: Evaluation | null;
  created_at: string;
}

export interface TraceDetail {
  id: string;
  request_id: string;
  kind: "chat" | "compare" | string;
  messages: Message[];
  output: string | null;
  model: string;
  status: "success" | "failed" | string;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost: number | null;
  latency_ms: number;
  is_mock: boolean;
  is_demo: boolean;
  created_at: string;
  attempts: Attempt[];
  evaluations: Evaluation[];
}

export interface TraceListResponse {
  items: TraceSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface DailyMetric {
  date: string;
  requests: number;
  successful: number;
  failed: number;
  cost: number;
}

export interface ModelMetric {
  model: string;
  requests: number;
  successful: number;
  failed: number;
  success_rate: number;
  cost: number | null;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
}

export interface MetricsResponse {
  days: number;
  include_demo: boolean;
  total_requests: number;
  successful_requests: number;
  failed_requests: number;
  demo_requests: number;
  total_traces_all_time: number;
  success_rate: number | null;
  total_cost: number | null;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
  daily: DailyMetric[];
  by_model: ModelMetric[];
}

export interface ModelsResponse {
  models: string[];
  fallback_order: string[];
  judge_model: string;
  mock_llm: boolean;
}

export interface CompareResultItem {
  trace_id: string;
  model: string;
  status: "success" | "failed";
  output: string | null;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost: number | null;
  latency_ms: number;
  is_mock: boolean;
  attempts: Attempt[];
}

export interface CompareResponse {
  request_id: string;
  results: CompareResultItem[];
}

export interface ApiKeyItem {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface ApiKeyCreated extends ApiKeyItem {
  key: string;
}

export interface ProviderStatus {
  provider: string;
  name: string;
  configured: boolean;
}

export interface FallbackSettingsResponse {
  fallback_order: string[];
  available_models: string[];
  judge_model: string;
  mock_llm: boolean;
  updated_at: string | null;
  providers: ProviderStatus[];
}

export type ProviderId = "openai" | "gemini" | "anthropic" | "groq" | "openrouter";

export interface ProviderCredential {
  id: string;
  provider: ProviderId;
  masked_key: string;
  status: "active" | "invalid" | "unreadable";
  created_at: string;
  updated_at: string;
}

export interface ProviderTestResult {
  provider: ProviderId;
  connected: boolean | null;
  message: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler;
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object" && "detail" in data) {
      const detail = (data as { detail: unknown }).detail;
      if (typeof detail === "string") return detail;
      if (Array.isArray(detail) && detail.length > 0) {
        const first = detail[0];
        if (first && typeof first === "object" && "msg" in first) {
          return String((first as { msg: unknown }).msg);
        }
      }
    }
  } catch {
    // Fall back to HTTP status text below.
  }
  return response.statusText || `Request failed (${response.status})`;
}

async function request<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; allowUnauthorized?: boolean } = {},
): Promise<T> {
  const { skipAuth, allowUnauthorized, headers: customHeaders, ...init } = options;
  const headers = new Headers(customHeaders);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!skipAuth) {
    const token = getStoredToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(`/api${path}`, { ...init, headers });
  if (response.status === 401 && !allowUnauthorized) {
    storeToken(null);
    onUnauthorized?.();
  }
  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  health: () => request<HealthResponse>("/health", { skipAuth: true }),
  ready: async (): Promise<ReadinessResponse> => {
    const response = await fetch("/api/health/ready");
    const data = (await response.json()) as ReadinessResponse;
    return data;
  },
  login: (email: string, password: string) =>
    request<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      skipAuth: true,
      allowUnauthorized: true,
    }),
  logout: () => request<void>("/auth/logout", { method: "POST", allowUnauthorized: true }),
  me: () => request<User>("/auth/me", { allowUnauthorized: true }),
  models: () => request<ModelsResponse>("/models"),
  metrics: (days: number, includeDemo: boolean) =>
    request<MetricsResponse>(`/metrics?days=${days}&include_demo=${includeDemo}`),
  traces: (params: {
    status?: string;
    kind?: string;
    model?: string;
    is_demo?: boolean;
    q?: string;
    page?: number;
    page_size?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set("status", params.status);
    if (params.kind) sp.set("kind", params.kind);
    if (params.model) sp.set("model", params.model);
    if (params.is_demo !== undefined) sp.set("is_demo", String(params.is_demo));
    if (params.q?.trim()) sp.set("q", params.q.trim());
    sp.set("page", String(params.page ?? 1));
    sp.set("page_size", String(params.page_size ?? 15));
    return request<TraceListResponse>(`/traces?${sp.toString()}`);
  },
  trace: (id: string) => request<TraceDetail>(`/traces/${id}`),
  evaluateTrace: (id: string) => request<Evaluation>(`/traces/${id}/evaluate`, { method: "POST" }),
  compare: (payload: { messages: Message[]; models: string[]; evaluate: boolean }) =>
    request<CompareResponse>("/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  fallbackSettings: () => request<FallbackSettingsResponse>("/settings/fallback"),
  saveFallbackOrder: (fallback_order: string[]) =>
    request<FallbackSettingsResponse>("/settings/fallback", {
      method: "PUT",
      body: JSON.stringify({ fallback_order }),
    }),
  providers: () => request<ProviderCredential[]>("/settings/providers"),
  saveProvider: (provider: ProviderId, api_key: string) =>
    request<ProviderCredential>(`/settings/providers/${provider}`, {
      method: "PUT",
      body: JSON.stringify({ provider, api_key }),
    }),
  deleteProvider: (provider: ProviderId) =>
    request<void>(`/settings/providers/${provider}`, { method: "DELETE" }),
  testProvider: (provider: ProviderId) =>
    request<ProviderTestResult>(`/settings/providers/${provider}/test`, { method: "POST" }),
  apiKeys: () => request<ApiKeyItem[]>("/settings/api-keys"),
  createApiKey: (name: string) =>
    request<ApiKeyCreated>("/settings/api-keys", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  revokeApiKey: (id: string) =>
    request<ApiKeyItem>(`/settings/api-keys/${id}`, { method: "DELETE" }),
};
