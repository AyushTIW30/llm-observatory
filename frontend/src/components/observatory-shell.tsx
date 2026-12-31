import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Activity, BarChart3, GitCompareArrows, LogOut, Settings2 } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { userInitials } from "@/lib/format";

const navigation = [
  { to: "/", label: "Overview", icon: BarChart3, exact: true },
  { to: "/traces", label: "Traces", icon: Activity, exact: false },
  { to: "/compare", label: "Compare", icon: GitCompareArrows, exact: false },
  { to: "/settings", label: "Settings", icon: Settings2, exact: false },
] as const;

export function ObservatoryShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    staleTime: 30_000,
  });

  const readyQuery = useQuery({
    queryKey: ["health", "ready"],
    queryFn: api.ready,
    refetchInterval: 30_000,
  });

  const countQuery = useQuery({
    queryKey: ["metrics", 14, true],
    queryFn: () => api.metrics(14, true),
    staleTime: 15_000,
  });

  const ready = readyQuery.data;
  const healthLabel = readyQuery.isLoading
    ? "Checking API status…"
    : readyQuery.isError
      ? "API unreachable"
      : ready?.status === "ok"
        ? "API, DB & Redis ready"
        : `Degraded (${[!ready?.database && "DB", !ready?.redis && "Redis"].filter(Boolean).join(", ")})`;

  const healthTone = readyQuery.isLoading
    ? "pending"
    : readyQuery.isError || ready?.status !== "ok"
      ? "degraded"
      : "healthy";

  const mockLlm = healthQuery.data?.mock_llm;
  const traceCount = countQuery.data?.total_traces_all_time;
  const email = user?.email ?? "";

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="brand-lockup" aria-label="LLM Observatory overview">
          <span className="brand-orbit" aria-hidden="true">
            <i />
            <b />
          </span>
          <span className="brand-name">
            LLM <strong>Observatory</strong>
          </span>
        </Link>

        <p className="sidebar-label sidebar-label-top">MONITOR</p>
        <nav className="primary-navigation" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  isActive ? "sidebar-link sidebar-link-active" : "sidebar-link"
                }
              >
                <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
                {item.label === "Traces" && typeof traceCount === "number" && (
                  <span className="nav-count">{traceCount}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-health" role="status" aria-live="polite">
            <span className={`health-dot ${healthTone}`} aria-hidden="true" />
            <span>{healthLabel}</span>
          </div>
          <div className="sidebar-profile">
            <div className="profile-avatar" aria-hidden="true">
              {userInitials(email)}
            </div>
            <div className="profile-copy">
              <span className="profile-name" title={email}>
                {email}
              </span>
              <span className="profile-role">Signed in</span>
            </div>
            <button
              type="button"
              className="profile-signout"
              aria-label="Sign out"
              title="Sign out"
              onClick={handleLogout}
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-context">
            <span className="topbar-workspace">LLM Observatory</span>
            <span className="topbar-divider">/</span>
            <span className="topbar-environment">
              <span className={`status-dot-inline ${healthTone}`} aria-hidden="true" />
              {healthLabel}
            </span>
          </div>
          <div className="topbar-actions">
            {mockLlm !== undefined && (
              <span className={mockLlm ? "demo-chip" : "live-chip"}>
                {mockLlm ? "MOCK LLM MODE" : "LIVE LLM MODE"}
              </span>
            )}
            <button type="button" className="topbar-signin" onClick={handleLogout}>
              Sign out <LogOut size={13} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="main-content">
          {mockLlm && (
            <div className="demo-notice" role="note">
              <span className="notice-mark">i</span>
              <span>
                <strong>Mock LLM mode is enabled.</strong> Gateway calls return simulated replies
                with estimated costs. Set <code>MOCK_LLM=false</code> and add provider keys in{" "}
                <code>.env</code> for live models.
              </span>
            </div>
          )}
          {children}
          <footer className="page-footer">
            <span>
              LLM Observatory <span className="footer-separator">·</span> {email}
            </span>
            <span>
              {mockLlm === undefined ? "Loading mode…" : mockLlm ? "Mock mode" : "Live mode"}
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
