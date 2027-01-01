import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Search, Sparkles, X } from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import { ErrorState, LoadingState } from "@/components/state-panel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { formatCost, formatLatency, formatShortDate, getProviderKey } from "@/lib/format";

const PAGE_SIZE = 15;

export function TracesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const statusParam = searchParams.get("status") ?? "";
  const currentFilter = statusParam === "success" || statusParam === "failed" ? statusParam : "";
  const kindParam = searchParams.get("kind") ?? "";
  const currentKind = kindParam === "chat" || kindParam === "compare" ? kindParam : "";
  const currentModel = searchParams.get("model") ?? "";
  const demoParam = searchParams.get("demo") ?? "all";
  const isDemo = demoParam === "demo" ? true : demoParam === "live" ? false : undefined;
  const currentQuery = searchParams.get("q") ?? "";
  const parsedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const selectedTraceId = searchParams.get("trace");

  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: api.models,
    staleTime: 60_000,
  });

  const tracesQuery = useQuery({
    queryKey: [
      "traces",
      currentFilter,
      currentKind,
      currentModel,
      demoParam,
      currentQuery,
      currentPage,
    ],
    queryFn: () =>
      api.traces({
        status: currentFilter || undefined,
        kind: currentKind || undefined,
        model: currentModel || undefined,
        is_demo: isDemo,
        q: currentQuery || undefined,
        page: currentPage,
        page_size: PAGE_SIZE,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ["trace", selectedTraceId],
    queryFn: () => api.trace(selectedTraceId!),
    enabled: Boolean(selectedTraceId),
    refetchInterval: (query) =>
      query.state.data?.evaluations.some((ev) => ev.status === "pending") ? 2000 : false,
  });

  const evaluateMutation = useMutation({
    mutationFn: (traceId: string) => api.evaluateTrace(traceId),
    onSuccess: (_ev, traceId) => {
      void queryClient.invalidateQueries({ queryKey: ["trace", traceId] });
      void queryClient.invalidateQueries({ queryKey: ["traces"] });
    },
  });

  function updateParams(updates: Record<string, string | null>, resetPage = true) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(updates)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage && !("page" in updates)) {
          next.delete("page");
        }
        return next;
      },
      { replace: true },
    );
  }

  function clearFilters() {
    setSearchParams({}, { replace: true });
  }

  const data = tracesQuery.data;
  const traces = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 1;
  const detail = detailQuery.data;

  return (
    <ObservatoryShell>
      <title>Traces · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OBSERVABILITY</p>
          <h1>Traces</h1>
          <p className="page-subtitle">
            Inspect prompts, outputs, retry/fallback attempts, latency, and judge scores.
          </p>
        </div>
        <span className="count-chip">
          {total.toLocaleString()} <span>matching trace{total === 1 ? "" : "s"}</span>
        </span>
      </div>

      <section className="panel traces-panel">
        <div className="trace-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter traces by status">
            {(
              [
                { value: "", label: "All" },
                { value: "success", label: "Successful" },
                { value: "failed", label: "Failed" },
              ] as const
            ).map((filter) => (
              <button
                key={filter.label}
                type="button"
                className={`filter-tab ${currentFilter === filter.value ? "selected" : ""}`}
                aria-pressed={currentFilter === filter.value}
                onClick={() => updateParams({ status: filter.value || null })}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="trace-filter-controls">
            <select
              className="filter-select"
              aria-label="Filter by kind"
              value={currentKind}
              onChange={(event) => updateParams({ kind: event.currentTarget.value || null })}
            >
              <option value="">All kinds</option>
              <option value="chat">Chat</option>
              <option value="compare">Compare</option>
            </select>

            <select
              className="filter-select"
              aria-label="Filter by model"
              value={currentModel}
              onChange={(event) => updateParams({ model: event.currentTarget.value || null })}
            >
              <option value="">All models</option>
              {(modelsQuery.data?.models ?? []).map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              aria-label="Filter by source"
              value={demoParam}
              onChange={(event) =>
                updateParams({
                  demo: event.currentTarget.value === "all" ? null : event.currentTarget.value,
                })
              }
            >
              <option value="all">Demo &amp; live</option>
              <option value="demo">Demo only</option>
              <option value="live">Non-demo only</option>
            </select>

            <label className="search-control">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Search traces</span>
              <input
                value={currentQuery}
                placeholder="Search prompt, model, ID…"
                onChange={(event) => updateParams({ q: event.currentTarget.value || null })}
              />
              {currentQuery && (
                <button
                  type="button"
                  className="clear-search"
                  aria-label="Clear search"
                  onClick={() => updateParams({ q: null })}
                >
                  <X size={14} />
                </button>
              )}
            </label>
          </div>
        </div>

        {tracesQuery.isLoading ? (
          <LoadingState label="Loading traces…" />
        ) : tracesQuery.isError ? (
          <ErrorState
            title="Failed to load traces"
            message={tracesQuery.error.message}
            onRetry={() => void tracesQuery.refetch()}
          />
        ) : traces.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Search size={20} />
            </div>
            <h2>No matching traces</h2>
            <p>Try adjusting your filters or send a request via Compare or POST /chat.</p>
            {(currentFilter ||
              currentKind ||
              currentModel ||
              demoParam !== "all" ||
              currentQuery) && (
              <button type="button" className="text-link button-link" onClick={clearFilters}>
                Clear filters <ArrowRight size={14} />
              </button>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table traces-table">
              <thead>
                <tr>
                  <th>Trace</th>
                  <th>Model</th>
                  <th>Kind</th>
                  <th>Status</th>
                  <th>Latency</th>
                  <th>Tokens</th>
                  <th>Cost</th>
                  <th>Created</th>
                  <th>
                    <span className="sr-only">Open details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {traces.map((trace) => (
                  <tr key={trace.id}>
                    <td>
                      <button
                        type="button"
                        className="trace-open-button"
                        onClick={() => updateParams({ trace: trace.id }, false)}
                      >
                        <span className="trace-title-row">
                          <span className="trace-title">{trace.prompt_preview}</span>
                          {trace.is_demo && <span className="demo-badge">DEMO</span>}
                          {trace.is_mock && !trace.is_demo && (
                            <span className="mock-badge">MOCK</span>
                          )}
                        </span>
                        <span className="trace-id">
                          {trace.id.slice(0, 8)}
                          {trace.attempt_count > 1 ? ` · ${trace.attempt_count} attempts` : ""}
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className="model-cell">
                        <span className={`provider-dot ${getProviderKey(trace.model)}`} />
                        {trace.model}
                      </span>
                    </td>
                    <td>
                      <span className="kind-pill">{trace.kind}</span>
                    </td>
                    <td>
                      <span className={`status-pill ${trace.status}`}>
                        {trace.status === "success" ? "Success" : "Failed"}
                      </span>
                    </td>
                    <td className="mono-cell">{formatLatency(trace.latency_ms)}</td>
                    <td className="mono-cell">
                      {trace.input_tokens !== null && trace.output_tokens !== null
                        ? (trace.input_tokens + trace.output_tokens).toLocaleString()
                        : "—"}
                    </td>
                    <td className="mono-cell">{formatCost(trace.cost)}</td>
                    <td className="time-cell">{formatShortDate(trace.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="row-arrow"
                        aria-label={`Open ${trace.id} details`}
                        onClick={() => updateParams({ trace: trace.id }, false)}
                      >
                        <ArrowRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-footer">
          <span>
            Page {currentPage} of {totalPages} · {total.toLocaleString()} total
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="order-button"
              aria-label="Previous page"
              disabled={currentPage <= 1 || tracesQuery.isFetching}
              onClick={() => updateParams({ page: String(currentPage - 1) }, false)}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="order-button"
              aria-label="Next page"
              disabled={currentPage >= totalPages || tracesQuery.isFetching}
              onClick={() => updateParams({ page: String(currentPage + 1) }, false)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>

      <Dialog
        open={Boolean(selectedTraceId)}
        onOpenChange={(open) => {
          if (!open) updateParams({ trace: null }, false);
        }}
      >
        <DialogContent className="trace-dialog">
          {detailQuery.isLoading ? (
            <LoadingState label="Loading trace detail…" />
          ) : detailQuery.isError ? (
            <ErrorState
              title="Could not load trace"
              message={detailQuery.error.message}
              onRetry={() => void detailQuery.refetch()}
            />
          ) : detail ? (
            <>
              <DialogHeader>
                <div className="detail-title-row">
                  <div>
                    <DialogTitle className="detail-heading-title">
                      Trace detail
                      {detail.is_demo && <span className="demo-badge">DEMO</span>}
                      {detail.is_mock && !detail.is_demo && (
                        <span className="mock-badge">MOCK</span>
                      )}
                    </DialogTitle>
                    <DialogDescription className="detail-id">
                      {detail.id} · {formatShortDate(detail.created_at)} · {detail.kind}
                    </DialogDescription>
                  </div>
                  <span className={`status-pill ${detail.status}`}>
                    {detail.status === "success" ? "Success" : "Failed"}
                  </span>
                </div>
              </DialogHeader>

              <div className="detail-metrics">
                <div>
                  <span>MODEL</span>
                  <strong>{detail.model}</strong>
                </div>
                <div>
                  <span>LATENCY</span>
                  <strong>{formatLatency(detail.latency_ms)}</strong>
                </div>
                <div>
                  <span>TOKENS</span>
                  <strong>
                    {detail.input_tokens?.toLocaleString() ?? "—"} in ·{" "}
                    {detail.output_tokens?.toLocaleString() ?? "—"} out
                  </strong>
                </div>
                <div>
                  <span>EST. COST</span>
                  <strong>{formatCost(detail.cost)}</strong>
                </div>
              </div>

              <div className="detail-block">
                <div className="detail-block-heading">
                  <span>Messages</span>
                  <span className="detail-label">{detail.messages.length}</span>
                </div>
                <div className="message-list">
                  {detail.messages.map((msg, idx) => (
                    <div key={idx} className="message-item">
                      <span className="message-role">{msg.role}</span>
                      <p>{msg.content}</p>
                    </div>
                  ))}
                </div>
              </div>

              {detail.status === "failed" ? (
                <div className="detail-error">
                  <strong>Error</strong>
                  <p>{detail.error || "Unknown error"}</p>
                </div>
              ) : (
                <div className="detail-block">
                  <div className="detail-block-heading">
                    <span>Output</span>
                    {detail.is_mock && <span className="detail-label">MOCK RESPONSE</span>}
                  </div>
                  <p className="output-text">{detail.output}</p>
                </div>
              )}

              <div className="detail-block">
                <div className="detail-block-heading">
                  <span>Attempts</span>
                  <span className="detail-label">{detail.attempts.length}</span>
                </div>
                {detail.attempts.length === 0 ? (
                  <p>No attempt records stored.</p>
                ) : (
                  <div className="attempt-list">
                    {detail.attempts.map((attempt) => (
                      <div key={attempt.seq} className="attempt-row">
                        <span className="fallback-rank">#{attempt.seq}</span>
                        <span className="attempt-model">{attempt.model}</span>
                        <span className={`status-pill ${attempt.status}`}>{attempt.status}</span>
                        <span className="mono-cell">{formatLatency(attempt.latency_ms)}</span>
                        <span className="mono-cell">{formatCost(attempt.cost)}</span>
                        {attempt.error && <p className="attempt-error">{attempt.error}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="detail-block">
                <div className="detail-block-heading">
                  <span>Evaluations (LLM-as-a-Judge)</span>
                  {detail.status === "success" && (
                    <button
                      type="button"
                      className="button-quiet button-sm"
                      disabled={evaluateMutation.isPending}
                      onClick={() => evaluateMutation.mutate(detail.id)}
                    >
                      <Sparkles size={13} aria-hidden="true" />
                      {evaluateMutation.isPending ? "Queuing…" : "Run judge"}
                    </button>
                  )}
                </div>
                {evaluateMutation.isError && (
                  <p className="inline-error">{evaluateMutation.error.message}</p>
                )}
                {detail.evaluations.length === 0 ? (
                  <p>
                    {detail.status === "success"
                      ? "No evaluations yet. Click Run judge to score this response."
                      : "Only successful traces can be evaluated."}
                  </p>
                ) : (
                  <div className="evaluation-list">
                    {detail.evaluations.map((ev) => (
                      <div key={ev.id} className="evaluation-card">
                        <div className="evaluation-header">
                          <span className={`status-pill ${ev.status}`}>{ev.status}</span>
                          <span className="evaluation-model">{ev.judge_model}</span>
                          <span className="mono-cell">{formatCost(ev.cost)}</span>
                        </div>
                        {ev.status === "success" && (
                          <>
                            <div className="score-row">
                              <span>
                                Relevance: <strong>{ev.relevance}/5</strong>
                              </span>
                              <span>
                                Correctness: <strong>{ev.correctness}/5</strong>
                              </span>
                              <span>
                                Completeness: <strong>{ev.completeness}/5</strong>
                              </span>
                            </div>
                            {ev.reason && <p>{ev.reason}</p>}
                          </>
                        )}
                        {ev.status === "failed" && ev.error && (
                          <p className="inline-error">{ev.error}</p>
                        )}
                        {ev.status === "pending" && <p>Evaluation is running…</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </ObservatoryShell>
  );
}
