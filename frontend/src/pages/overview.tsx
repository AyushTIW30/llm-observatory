import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Coins,
  Gauge,
  Sparkles,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
} from "recharts";

import { ObservatoryShell } from "@/components/observatory-shell";
import { demoTraces, modelSpend, requestTrend } from "@/lib/observatory-data";

const metrics = [
  {
    label: "Total requests",
    value: "24,891",
    change: "+12.4%",
    trend: "up",
    icon: Sparkles,
    foot: "vs. previous 14 days",
  },
  {
    label: "Success rate",
    value: "98.7%",
    change: "+0.8%",
    trend: "up",
    icon: Gauge,
    foot: "vs. previous 14 days",
  },
  {
    label: "Median latency",
    value: "842 ms",
    change: "−6.2%",
    trend: "down",
    icon: Clock3,
    foot: "faster than previous period",
  },
  {
    label: "Estimated cost",
    value: "$38.42",
    change: "+4.1%",
    trend: "up",
    icon: Coins,
    foot: "estimated · sample pricing",
  },
] as const;

export function OverviewPage() {
  const recentTraces = demoTraces.slice(0, 5);

  return (
    <ObservatoryShell>
      <title>Overview · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MONITORING</p>
          <h1>Overview</h1>
          <p className="page-subtitle">
            A clear view of your model activity, reliability, and spend.
          </p>
        </div>
        <div className="range-chip">
          <span className="range-dot" /> Last 14 days <span className="range-caret">⌄</span>
        </div>
      </div>

      <section className="metric-grid" aria-label="Sample key metrics">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          const TrendIcon = metric.trend === "up" ? ArrowUpRight : ArrowDownRight;
          return (
            <article key={metric.label} className="metric-card">
              <div className="metric-card-top">
                <span>{metric.label}</span>
                <span className="metric-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="metric-value">{metric.value}</div>
              <div className="metric-foot">
                <span className={`metric-change ${metric.trend}`}>
                  <TrendIcon size={13} />
                  {metric.change}
                </span>
                <span>{metric.foot}</span>
              </div>
            </article>
          );
        })}
      </section>

      <section className="chart-grid" aria-label="Sample usage charts">
        <article className="panel chart-panel requests-panel">
          <div className="panel-heading">
            <div>
              <h2>Request volume</h2>
              <p>Daily model calls across your workspace</p>
            </div>
            <div className="chart-legend">
              <span className="legend-dot requests-dot" /> Requests{" "}
              <span className="legend-dot success-dot" /> Successful
            </div>
          </div>
          <div className="chart-summary">
            <strong>24.9k</strong>
            <span>
              requests <b>+12.4%</b>
            </span>
          </div>
          <div className="chart-canvas request-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={requestTrend} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="requestFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  interval={2}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={(value: number) => `${value / 1000}k`}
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
              <p>Estimated spend over the selected period</p>
            </div>
            <button
              className="icon-button chart-menu"
              aria-label="Cost chart information"
              title="Sample pricing estimate"
            >
              ···
            </button>
          </div>
          <div className="spend-total">
            <strong>$38.42</strong>
            <span>estimated total</span>
          </div>
          <div className="chart-canvas spend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={modelSpend}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 0, bottom: 0 }}
                barCategoryGap={16}
              >
                <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 5" />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  tickFormatter={(value: number) => `$${value}`}
                />
                <YAxis
                  type="category"
                  dataKey="model"
                  width={102}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                />
                <Tooltip
                  formatter={(value: number) => [`$${value.toFixed(2)}`, "Estimated cost"]}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    color: "var(--foreground)",
                  }}
                />
                <Bar dataKey="spend" fill="var(--chart-1)" radius={[0, 5, 5, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="spend-caption">
            <span className="caption-dot" /> Pricing is illustrative sample data
          </div>
        </article>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading recent-heading">
          <div>
            <h2>Recent traces</h2>
            <p>A sample of the latest model activity</p>
          </div>
          <Link to="/traces" className="text-link">
            View all traces <ArrowRight size={14} />
          </Link>
        </div>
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
                    <span className="trace-title">{trace.task}</span>
                    <span className="trace-id">{trace.id}</span>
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
                    {trace.cost === null ? "—" : `$${trace.cost.toFixed(4)}`}
                  </td>
                  <td className="time-cell">{trace.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ObservatoryShell>
  );
}
