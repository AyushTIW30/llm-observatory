import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { App } from "@/App";

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("routing", () => {
  it.each([
    ["/", "Overview"],
    ["/traces", "Traces"],
    ["/compare", "Compare models"],
    ["/settings", "Settings"],
    ["/nope", "Page not found"],
  ])("renders %s", (path, heading) => {
    renderAt(path);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it("reads the trace filter from the URL", () => {
    renderAt("/traces?status=failed");
    expect(screen.getByText("Showing 1 of 8 sample records")).toBeInTheDocument();
  });
});
