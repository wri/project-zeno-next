import { describe, expect, it } from "vitest";
import { formatLoadedAt } from "../loaded-at";

describe("formatLoadedAt", () => {
  // Local times, so the cases hold in any time zone.
  const now = new Date(2026, 10, 23, 16, 5).getTime();

  it.each([
    ["earlier today", new Date(2026, 10, 23, 14, 41), "2:41 PM"],
    ["just after midnight", new Date(2026, 10, 23, 0, 3), "12:03 AM"],
    ["yesterday", new Date(2026, 10, 22, 14, 41), "Nov 22, 2:41 PM"],
  ])("%s", (_, loadedAt, expected) => {
    expect(formatLoadedAt(loadedAt.getTime(), now)).toBe(expected);
  });
});
