import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "@/App";
import { TOKEN_STORAGE_KEY } from "@/lib/api";
import { AuthProvider } from "@/lib/auth";

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("routing and auth", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated visitors to the login page", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
  });

  it("renders authenticated pages from real API responses", async () => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, "fake-jwt");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({
          id: 1,
          email: "tester@example.com",
          created_at: "2026-12-01T00:00:00Z",
        });
      }
      if (url.endsWith("/api/health")) {
        return jsonResponse({ status: "ok", mock_llm: true });
      }
      if (url.endsWith("/api/health/ready")) {
        return jsonResponse({ status: "ok", database: true, redis: true });
      }
      if (url.includes("/api/metrics")) {
        return jsonResponse({
          days: 14,
          include_demo: true,
          total_requests: 3,
          successful_requests: 2,
          failed_requests: 1,
          demo_requests: 1,
          total_traces_all_time: 3,
          success_rate: 66.7,
          total_cost: 0.0123,
          p50_latency_ms: 420,
          p95_latency_ms: 910,
          daily: [{ date: "2026-12-30", requests: 3, successful: 2, failed: 1, cost: 0.0123 }],
          by_model: [
            {
              model: "openai/gpt-6.1-terra",
              requests: 3,
              successful: 2,
              failed: 1,
              success_rate: 66.7,
              cost: 0.0123,
              p50_latency_ms: 420,
              p95_latency_ms: 910,
            },
          ],
        });
      }
      if (url.includes("/api/traces")) {
        return jsonResponse({
          items: [
            {
              id: "11111111-1111-1111-1111-111111111111",
              request_id: "22222222-2222-2222-2222-222222222222",
              kind: "chat",
              prompt_preview: "Test prompt",
              model: "openai/gpt-6.1-terra",
              status: "success",
              error: null,
              input_tokens: 10,
              output_tokens: 20,
              cost: 0.001,
              latency_ms: 420,
              is_mock: true,
              is_demo: true,
              attempt_count: 1,
              latest_evaluation: null,
              created_at: "2026-12-30T10:00:00Z",
            },
          ],
          total: 1,
          page: 1,
          page_size: 15,
          total_pages: 1,
        });
      }
      if (url.endsWith("/api/models")) {
        return jsonResponse({
          models: ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"],
          fallback_order: ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"],
          judge_model: "openai/gpt-6.1-terra",
          mock_llm: true,
        });
      }
      if (url.endsWith("/api/settings/fallback")) {
        return jsonResponse({
          fallback_order: ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"],
          available_models: ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"],
          judge_model: "openai/gpt-6.1-terra",
          mock_llm: true,
          updated_at: null,
          providers: [{ provider: "openai", name: "OpenAI", configured: false }],
        });
      }
      if (url.endsWith("/api/settings/api-keys")) {
        return jsonResponse([]);
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    renderAt("/traces");
    expect(await screen.findByRole("heading", { level: 1, name: "Traces" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Test prompt")).toBeInTheDocument());
    expect(screen.getByText("DEMO")).toBeInTheDocument();
    expect(screen.getAllByText("tester@example.com").length).toBeGreaterThan(0);
    expect(screen.getAllByText("API, DB & Redis ready").length).toBeGreaterThan(0);
  });

  it("renders a not-found page for unknown paths", async () => {
    renderAt("/nope");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });
});
