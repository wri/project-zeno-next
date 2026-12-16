import { describe, expect, it } from "vitest";
import { newPerWeek } from "../new-per-week";
import { subscription } from "./fixtures";

const started = (...days: string[]) =>
  days.map((day, i) =>
    subscription(String(i), { created_at: `${day}T12:00:00` })
  );

// Mondays: 2026-11-02, 11-09, 11-16, 11-23, 11-30, 12-07 and 12-14.
describe("newPerWeek", () => {
  it("shows the last 6 weeks to until when from is not set", () => {
    expect(
      newPerWeek(
        // 2026-11-04 is before the 6 weeks, so it is not counted.
        started("2026-11-04", "2026-11-10", "2026-11-15", "2026-12-15"),
        { from: null, until: "2026-12-16" }
      )
    ).toEqual([
      { start: "2026-11-09", end: "2026-11-15", count: 2 },
      { start: "2026-11-16", end: "2026-11-22", count: 0 },
      { start: "2026-11-23", end: "2026-11-29", count: 0 },
      { start: "2026-11-30", end: "2026-12-06", count: 0 },
      { start: "2026-12-07", end: "2026-12-13", count: 0 },
      // Cut to until.
      { start: "2026-12-14", end: "2026-12-16", count: 1 },
    ]);
  });

  it("shows 6 weeks of zeros with no subscriptions", () => {
    const weeks = newPerWeek([], { from: null, until: "2026-12-16" });
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.count === 0)).toBe(true);
  });

  it("matches from and until, cutting the first and last week", () => {
    expect(
      newPerWeek(started("2026-11-04", "2026-11-25", "2026-12-02"), {
        from: "2026-11-04",
        until: "2026-12-02",
      })
    ).toEqual([
      { start: "2026-11-04", end: "2026-11-08", count: 1 },
      { start: "2026-11-09", end: "2026-11-15", count: 0 },
      { start: "2026-11-16", end: "2026-11-22", count: 0 },
      { start: "2026-11-23", end: "2026-11-29", count: 1 },
      { start: "2026-11-30", end: "2026-12-02", count: 1 },
    ]);
  });

  it("gives one week when from and until are in the same week", () => {
    expect(
      newPerWeek(started("2026-12-15"), {
        from: "2026-12-15",
        until: "2026-12-16",
      })
    ).toEqual([{ start: "2026-12-15", end: "2026-12-16", count: 1 }]);
  });

  it("keeps a start after until", () => {
    expect(
      newPerWeek(started("2026-12-14", "2026-12-17"), {
        from: "2026-12-14",
        until: "2026-12-16",
      })
    ).toEqual([{ start: "2026-12-14", end: "2026-12-17", count: 2 }]);
  });
});
