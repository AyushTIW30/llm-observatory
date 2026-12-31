import { Link, Route, Routes } from "react-router-dom";

import { ComparePage } from "@/pages/compare";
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
      <Route path="/" element={<OverviewPage />} />
      <Route path="/traces" element={<TracesPage />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
