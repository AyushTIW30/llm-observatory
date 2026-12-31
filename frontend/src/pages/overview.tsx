import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Clock3, Coins, Gauge } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ObservatoryShell } from "@/components/observatory-shell";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { api } from "@/lib/api";
import {
  formatCost,
  formatDayLabel,
  formatLatency,
  formatShortDate,
  getProviderKey,
  getShortModelName,
} from "@/lib/format";

const DAY_OPTIONS = [7, 14, 30] as const;

export function OverviewPage() {
  const [days, setDays] = useState<number>(14);
  const [includeDemo, setIncludeDemo] = useState<boolean>(true);

  const metricsQuery = useQuery({
    queryKey: ["metrics", days, includeDemo],
    queryFn: () => api.metrics(days, includeDemo),
  });

  const recentQuery = useQuery({
    queryKey: ["traces", "recent", includeDemo],
    queryFn: () =>
      api.traces({
        page: 1,
        page_size: 5,
        is_demo: includeDemo ? undefined : false,
      }),
  });

  const metrics = metricsQuery.data;
  const recentTraces = recentQuery.data?.items ?? [];

  const dailyChartData = (metrics?.daily ?? []).map((item) => ({
    ...item,
    label: formatDayLabel(item.date),
  }));

  const modelChartData = (metrics?.by_model ?? []).map((item) => ({
    ...item,
    shortName: getShortModelName(item.model),
    spend: item.cost ?? 0,
  }));

  return (
    <ObservatoryShell>
      <title>Overview · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MONITORING</p>
          <h1>Overview</h1>
          <p className="page-subtitle">
            Request volume, reliability, latency percentiles, and estimated spend.
          </p>
        </div>
        <div className="overview-controls">
          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(event) => setIncludeDemo(event.currentTarget.checked)}
            />
            <span>Include demo traces</span>
          </label>
          <div className="filter-tabs window-tabs" role="group" aria-label="Time range">
            {DAY_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`filter-tab ${days === option ? "selected" : ""}`}
                aria-pressed={days === option}
                onClick={() => setDays(option)}
              >
                {option}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {metricsQuery.isLoading ? (
        <section className="panel">
          <LoadingState label="Loading metrics…" />
        </section>
      ) : metricsQuery.isError ? (
        <section className="panel">
          <ErrorState
            title="Failed to load metrics"
            message={metricsQuery.error.message}
            onRetry={() => void metricsQuery.refetch()}
          />
        </section>
      ) : metrics ? (
        <>
          {metrics.demo_requests > 0 && includeDemo && (
            <div className="demo-inline-banner" role="note">
              <span className="demo-badge">DEMO</span>
              <span>
                Includes <strong>{metrics.demo_requests}</strong> seeded demo trace
                {metrics.demo_requests === 1 ? "" : "s"} out of{" "}
                <strong>{metrics.total_requests}</strong> total in the last {days} days.
              </span>
            </div>
          )}

          <section className="metric-grid" aria-label="Key metrics">
            <article className="metric-card">
              <div className="metric-card-top">
                <span>Total requests</span>
                <span className="metric-icon">
                  <Activity size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="metric-value">{metrics.total_requests.toLocaleString()}</div>
              <div className="metric-foot">
                <span>
                  {metrics.successful_requests} ok · {metrics.failed_requests} failed
                </span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Success rate</span>
                <span className="metric-icon">
                  <Gauge size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="metric-value">
                {metrics.success_rate === null ? "—" : `${metrics.success_rate.toFixed(1)}%`}
              </div>
              <div className="metric-foot">
                <span>Last {days} days</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Latency (p50 / p95)</span>
                <span className="metric-icon">
                  <Clock3 size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="metric-value">{formatLatency(metrics.p50_latency_ms)}</div>
              <div className="metric-foot">
                <span>p95: {formatLatency(metrics.p95_latency_ms)}</span>
              </div>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Estimated cost</span>
                <span className="metric-icon">
                  <Coins size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="metric-value">{formatCost(metrics.total_cost, true)}</div>
              <div className="metric-foot">
                <span>
                  {metrics.total_cost === null
                    ? "No priced traces yet"
                    : "Based on LiteLLM pricing"}
                </span>
              </div>
            </article>
          </section>

          {metrics.total_requests === 0 ? (
            <section className="panel empty-state">
              <div className="empty-state-icon">
                <Activity size={20} />
              </div>
              <h2>No traces in the last {days} days</h2>
              <p>
                Run a comparison or call <code>POST /chat</code> to see metrics and charts here.
              </p>
              <Link to="/compare" className="text-link">
                Compare models <ArrowRight size={14} />
              </Link>
            </section>
          ) : (
            <section className="chart-grid" aria-label="Usage charts">
              <article className="panel chart-panel requests-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Request volume</h2>
                    <p>Daily calls over the last {days} days</p>
                  </div>
                  <div className="chart-legend">
                    <span className="legend-dot requests-dot" /> Requests{" "}
                    <span className="legend-dot success-dot" /> Successful
                  </div>
                </div>
                <div className="chart-summary">
                  <strong>{metrics.total_requests.toLocaleString()}</strong>
                  <span>requests</span>
                </div>
                <div className="chart-canvas request-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={dailyChartData}
                      margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="requestFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        vertical={false}
                        stroke="var(--border)"
                        strokeDasharray="4 5"
                      />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                        dy={10}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 12,
                          color: "var(--foreground)",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="requests"
                        name="Requests"
                        stroke="var(--chart-1)"
                        strokeWidth={2.2}
                        fill="url(#requestFill)"
                        activeDot={{ r: 4 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="successful"
                        name="Successful"
                        stroke="var(--chart-2)"
                        strokeWidth={1.8}
                        fill="transparent"
                        activeDot={{ r: 3 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className="panel chart-panel spend-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Cost by model</h2>
                    <p>Estimated spend over the last {days} days</p>
                  </div>
                </div>
                <div className="spend-total">
                  <strong>{formatCost(metrics.total_cost, true)}</strong>
                  <span>estimated total</span>
                </div>
                <div className="chart-canvas spend-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={modelChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 0, bottom: 0 }}
                      barCategoryGap={16}
                    >
                      <CartesianGrid
                        horizontal={false}
                        stroke="var(--border)"
                        strokeDasharray="4 5"
                      />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                        tickFormatter={(value: number) => `$${value.toFixed(3)}`}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={118}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                      />
                      <Tooltip
                        formatter={(value: number) => [formatCost(value), "Estimated cost"]}
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 12,
                          color: "var(--foreground)",
                        }}
                      />
                      <Bar
                        dataKey="spend"
                        fill="var(--chart-1)"
                        radius={[0, 5, 5, 0]}
                        barSize={14}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="spend-caption">
                  <span className="caption-dot" /> Costs are computed from LiteLLM&apos;s price list
                </div>
              </article>
            </section>
          )}
        </>
      ) : null}

      <section className="panel recent-panel">
        <div className="panel-heading recent-heading">
          <div>
            <h2>Recent traces</h2>
            <p>Latest recorded model calls</p>
          </div>
          <Link to="/traces" className="text-link">
            View all traces <ArrowRight size={14} />
          </Link>
        </div>
        {recentQuery.isLoading ? (
          <LoadingState label="Loading recent traces…" />
        ) : recentQuery.isError ? (
          <ErrorState
            title="Failed to load recent traces"
            message={recentQuery.error.message}
            onRetry={() => void recentQuery.refetch()}
          />
        ) : recentTraces.length === 0 ? (
          <div className="empty-state">
            <p>No traces recorded yet.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table recent-table">
              <thead>
                <tr>
                  <th>Trace</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th>Latency</th>
                  <th>Cost</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {recentTraces.map((trace) => (
                  <tr key={trace.id}>
                    <td>
                      <Link to={`/traces?trace=${trace.id}`} className="trace-open-button">
                        <span className="trace-title-row">
                          <span className="trace-title">{trace.prompt_preview}</span>
                          {trace.is_demo && <span className="demo-badge">DEMO</span>}
                          {trace.is_mock && !trace.is_demo && (
                            <span className="mock-badge">MOCK</span>
                          )}
                        </span>
                        <span className="trace-id">{trace.id.slice(0, 8)}</span>
                      </Link>
                    </td>
                    <td>
                      <span className="model-cell">
                        <span className={`provider-dot ${getProviderKey(trace.model)}`} />
                        {trace.model}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill ${trace.status}`}>
                        {trace.status === "success" ? "Success" : "Failed"}
                      </span>
                    </td>
                    <td className="mono-cell">{formatLatency(trace.latency_ms)}</td>
                    <td className="mono-cell">{formatCost(trace.cost)}</td>
                    <td className="time-cell">{formatShortDate(trace.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ObservatoryShell>
  );
}
