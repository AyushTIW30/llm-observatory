import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  GitCompareArrows,
  Settings2,
  Waypoints,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const navigation = [
  { to: "/", label: "Overview", icon: BarChart3, exact: true },
  { to: "/traces", label: "Traces", icon: Activity, exact: false },
  { to: "/compare", label: "Compare", icon: GitCompareArrows, exact: false },
  { to: "/settings", label: "Settings", icon: Settings2, exact: false },
] as const;

export function ObservatoryShell({ children }: { children: React.ReactNode }) {
  const [authOpen, setAuthOpen] = useState(false);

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

        <div className="workspace-switcher">
          <div className="workspace-avatar">A</div>
          <div className="workspace-copy">
            <span className="workspace-name">Acme workspace</span>
            <span className="workspace-subtitle">Development</span>
          </div>
          <span className="workspace-chevron" aria-hidden="true">
            ⌄
          </span>
        </div>

        <p className="sidebar-label">MONITOR</p>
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
                {item.label === "Traces" && <span className="nav-count">8</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-health">
            <span className="health-dot" />
            <span>All systems nominal</span>
          </div>
          <div className="sidebar-profile">
            <div className="profile-avatar">AT</div>
            <div className="profile-copy">
              <span className="profile-name">Alex Taylor</span>
              <span className="profile-role">Demo workspace</span>
            </div>
            <span className="profile-more" aria-hidden="true">
              ···
            </span>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-context">
            <span className="topbar-workspace">Acme workspace</span>
            <span className="topbar-divider">/</span>
            <span className="topbar-environment">
              <span /> Development
            </span>
          </div>
          <div className="topbar-actions">
            <span className="demo-chip">DEMO ENVIRONMENT</span>
            <button type="button" className="topbar-signin" onClick={() => setAuthOpen(true)}>
              Sign in <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="main-content">
          <div className="demo-notice" role="note">
            <span className="notice-mark">i</span>
            <span>
              <strong>Sample workspace.</strong> Metrics, traces, and model outputs are demo data.
              No provider requests are sent.
            </span>
          </div>
          {children}
          <footer className="page-footer">
            <span>
              LLM Observatory <span className="footer-separator">·</span> Frontend preview
            </span>
            <span>Sample data only</span>
          </footer>
        </main>
      </div>

      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="observatory-dialog">
          <DialogHeader>
            <DialogTitle>Sign-in isn’t connected</DialogTitle>
            <DialogDescription>
              This preview opens directly into sample data. Account access needs server setup; this
              screen does not accept or store a password.
            </DialogDescription>
          </DialogHeader>
          <div className="dialog-note">
            <Waypoints size={18} />
            <span>You can continue exploring the demo workspace without an account.</span>
          </div>
          <DialogFooter>
            <button type="button" className="button-primary" onClick={() => setAuthOpen(false)}>
              Back to demo
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
