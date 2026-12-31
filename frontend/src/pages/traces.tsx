import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Search, X } from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { demoTraces, type TraceRecord } from "@/lib/observatory-data";

type TraceFilter = "all" | "success" | "failed";

export function TracesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedTrace, setSelectedTrace] = useState<TraceRecord | null>(null);
  const status = searchParams.get("status");
  const currentFilter: TraceFilter = status === "success" || status === "failed" ? status : "all";
  const currentQuery = searchParams.get("q") ?? "";
  const traces = useMemo(() => {
    const normalizedQuery = currentQuery.trim().toLowerCase();
    return demoTraces.filter((trace) => {
      const matchesStatus = currentFilter === "all" || trace.status === currentFilter;
      const matchesQuery =
        !normalizedQuery ||
        [trace.task, trace.model, trace.id, trace.provider].some((value) =>
          value.toLowerCase().includes(normalizedQuery),
        );
      return matchesStatus && matchesQuery;
    });
  }, [currentFilter, currentQuery]);

  function setParam(key: "status" | "q", value: string) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <ObservatoryShell>
      <title>Traces · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OBSERVABILITY</p>
          <h1>Traces</h1>
          <p className="page-subtitle">
            Inspect prompts, outputs, latency, and errors across sample requests.
          </p>
        </div>
        <span className="count-chip">
          {traces.length} <span>sample traces</span>
        </span>
      </div>

      <section className="panel traces-panel">
        <div className="trace-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter traces by status">
            {(["all", "success", "failed"] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                className={`filter-tab ${currentFilter === filter ? "selected" : ""}`}
                aria-pressed={currentFilter === filter}
                onClick={() => setParam("status", filter)}
              >
                {filter === "all" ? "All traces" : filter === "success" ? "Successful" : "Failed"}
                <span>
                  {filter === "all"
                    ? demoTraces.length
                    : demoTraces.filter((trace) => trace.status === filter).length}
                </span>
              </button>
            ))}
          </div>
          <label className="search-control">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search traces</span>
            <input
              value={currentQuery}
              placeholder="Search traces or models…"
              onChange={(event) => setParam("q", event.currentTarget.value)}
            />
            {currentQuery && (
              <button
                type="button"
                className="clear-search"
                aria-label="Clear search"
                onClick={() => setParam("q", "")}
              >
                <X size={14} />
              </button>
            )}
          </label>
        </div>

        <div className="table-scroll">
          <table className="data-table traces-table">
            <thead>
              <tr>
                <th>Trace</th>
                <th>Model</th>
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
                      onClick={() => setSelectedTrace(trace)}
                    >
                      <span className="trace-title">{trace.task}</span>
                      <span className="trace-id">{trace.id}</span>
                    </button>
                  </td>
                  <td>
                    <span className="model-cell">
                      <span className={`provider-dot ${trace.provider.toLowerCase()}`} />
                      {trace.model}
                    </span>
                  </td>
                  <td>
                    <span className={`status-pill ${trace.status}`}>
                      {trace.status === "success" ? "Success" : "Failed"}
                    </span>
                  </td>
                  <td className="mono-cell">{trace.latencyMs.toLocaleString()} ms</td>
                  <td className="mono-cell">
                    {trace.inputTokens + trace.outputTokens > 0
                      ? (trace.inputTokens + trace.outputTokens).toLocaleString()
                      : "—"}
                  </td>
                  <td className="mono-cell">
                    {trace.cost === null ? "—" : `$${trace.cost.toFixed(4)}`}
                  </td>
                  <td className="time-cell">{trace.createdAt}</td>
                  <td>
                    <button
                      type="button"
                      className="row-arrow"
                      aria-label={`Open ${trace.id} details`}
                      onClick={() => setSelectedTrace(trace)}
                    >
                      <ArrowRight size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {traces.length === 0 && (
            <div className="empty-state">
              <div className="empty-state-icon">
                <Search size={20} />
              </div>
              <h2>No matching traces</h2>
              <p>Try a different search or status filter.</p>
              <Link to="/traces" className="text-link">
                Clear filters <ArrowRight size={14} />
              </Link>
            </div>
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing {traces.length} of {demoTraces.length} sample records
          </span>
          <span>Seeded demo data</span>
        </div>
      </section>

      <Dialog
        open={selectedTrace !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTrace(null);
        }}
      >
        <DialogContent className="trace-dialog">
          {selectedTrace && (
            <>
              <DialogHeader>
                <div className="detail-title-row">
                  <div>
                    <DialogTitle>{selectedTrace.task}</DialogTitle>
                    <DialogDescription className="detail-id">
                      {selectedTrace.id} · {selectedTrace.createdAt}
                    </DialogDescription>
                  </div>
                  <span className={`status-pill ${selectedTrace.status}`}>
                    {selectedTrace.status === "success" ? "Success" : "Failed"}
                  </span>
                </div>
              </DialogHeader>
              <div className="detail-metrics">
                <div>
                  <span>MODEL</span>
                  <strong>{selectedTrace.model}</strong>
                </div>
                <div>
                  <span>LATENCY</span>
                  <strong>{selectedTrace.latencyMs.toLocaleString()} ms</strong>
                </div>
                <div>
                  <span>TOKENS</span>
                  <strong>
                    {selectedTrace.inputTokens.toLocaleString()} in ·{" "}
                    {selectedTrace.outputTokens.toLocaleString()} out
                  </strong>
                </div>
                <div>
                  <span>EST. COST</span>
                  <strong>
                    {selectedTrace.cost === null
                      ? "Unavailable"
                      : `$${selectedTrace.cost.toFixed(4)}`}
                  </strong>
                </div>
              </div>
              <div className="detail-block">
                <div className="detail-block-heading">
                  <span>Prompt</span>
                  <span className="detail-label">SAMPLE INPUT</span>
                </div>
                <p>{selectedTrace.prompt}</p>
              </div>
              {selectedTrace.status === "failed" ? (
                <div className="detail-error">
                  <strong>Sample error</strong>
                  <p>{selectedTrace.error}</p>
                </div>
              ) : (
                <div className="detail-block">
                  <div className="detail-block-heading">
                    <span>Model output</span>
                    <span className="detail-label">SAMPLE OUTPUT</span>
                  </div>
                  <p className="output-text">{selectedTrace.output}</p>
                </div>
              )}
              <p className="detail-disclaimer">
                This is a seeded sample record. It was not sent to or returned by a live model.
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </ObservatoryShell>
  );
}
