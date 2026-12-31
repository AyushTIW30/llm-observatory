import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { LockKeyhole } from "lucide-react";

import { useAuth } from "@/lib/auth";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <title>Sign in · LLM Observatory</title>
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-orbit" aria-hidden="true">
            <i />
            <b />
          </span>
          <span className="brand-name">
            LLM <strong>Observatory</strong>
          </span>
        </div>

        <h1>Sign in</h1>
        <p className="login-subtitle">Monitor traces, latency, cost, and model evaluations.</p>

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              placeholder="you@example.com"
            />
          </label>

          <label className="form-field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              placeholder="Enter password"
            />
          </label>

          <button type="submit" className="button-primary login-submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="login-note">
          <LockKeyhole size={14} aria-hidden="true" />
          <span>
            The local demo account is created on startup from <code>DEMO_USER_EMAIL</code> and{" "}
            <code>DEMO_USER_PASSWORD</code> in <code>.env</code>.
          </span>
        </div>
      </div>
    </div>
  );
}
