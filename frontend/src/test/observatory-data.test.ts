import { describe, expect, it } from "vitest";

import {
  DEFAULT_FALLBACK_ORDER,
  moveFallbackItem,
  parseFallbackOrder,
} from "@/lib/observatory-data";

describe("fallback priority demo settings", () => {
  it("moves one configured model up without changing the others", () => {
    const start = [...DEFAULT_FALLBACK_ORDER];
    const expected = [start[1], start[0], start[2], start[3]];
    expect(moveFallbackItem(start, start[1] ?? "", -1)).toEqual(expected);
  });

  it("keeps unknown, repeated, or malformed saved values out of the order", () => {
    const restored = parseFallbackOrder(
      JSON.stringify([DEFAULT_FALLBACK_ORDER[1], "unknown", DEFAULT_FALLBACK_ORDER[1]]),
    );
    expect(restored).toEqual([
      DEFAULT_FALLBACK_ORDER[1],
      DEFAULT_FALLBACK_ORDER[0],
      DEFAULT_FALLBACK_ORDER[2],
      DEFAULT_FALLBACK_ORDER[3],
    ]);
    expect(parseFallbackOrder("not-json")).toEqual(DEFAULT_FALLBACK_ORDER);
  });
});
