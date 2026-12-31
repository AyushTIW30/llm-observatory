import { Link, Route, Routes } from "react-router-dom";

import { RequireAuth } from "@/lib/auth";
import { ComparePage } from "@/pages/compare";
import { LoginPage } from "@/pages/login";
import { OverviewPage } from "@/pages/overview";
import { SettingsPage } from "@/pages/settings";
import { TracesPage } from "@/pages/traces";

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link to="/" className="text-link">
        Go to overview
      </Link>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <OverviewPage />
          </RequireAuth>
        }
      />
      <Route
        path="/traces"
        element={
          <RequireAuth>
            <TracesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/compare"
        element={
          <RequireAuth>
            <ComparePage />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
