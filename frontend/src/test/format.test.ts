import { describe, expect, it } from "vitest";

import {
  formatCost,
  formatLatency,
  getProviderKey,
  getProviderLabel,
  moveItem,
  userInitials,
} from "@/lib/format";

describe("format helpers", () => {
  it("moves fallback items safely", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("formats cost, latency, providers, and initials", () => {
    expect(formatCost(null)).toBe("—");
    expect(formatCost(0.0042)).toBe("$0.0042");
    expect(formatCost(1.5, true)).toBe("$1.50");
    expect(formatLatency(420)).toBe("420 ms");
    expect(formatLatency(1500)).toBe("1.50 s");
    expect(getProviderKey("gemini/gemini-pro-latest")).toBe("google");
    expect(getProviderLabel("anthropic/claude-haiku-5-5")).toBe("Anthropic");
    expect(userInitials("demo.user@observatory.local")).toBe("DU");
  });
});
