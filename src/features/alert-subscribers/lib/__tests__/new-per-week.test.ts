import { describe, expect, it } from "vitest";
import { newPerWeek } from "../new-per-week";
import { subscription } from "./fixtures";

const started = (...days: string[]) =>
  days.map((day, i) =>
    subscription(String(i), { created_at: `${day}T12:00:00` })
  );

// 2026-11-02, 11-09, 11-16, 11-23, 11-30, 12-07 and 12-14 are Mondays.
describe("newPerWeek", () => {
  it("is empty with no subscriptions", () => {
    expect(newPerWeek([], { from: null, until: "2026-12-16" })).toEqual([]);
  });

  it("counts each Monday-to-Sunday week, zeros included, to the week of until", () => {
    expect(
      newPerWeek(
        started("2026-11-04", "2026-11-08", "2026-11-09", "2026-11-25"),
        { from: null, until: "2026-12-02" }
      )
    ).toEqual([
      { start: "2026-11-02", end: "2026-11-08", count: 2 },
      { start: "2026-11-09", end: "2026-11-15", count: 1 },
      { start: "2026-11-16", end: "2026-11-22", count: 0 },
      { start: "2026-11-23", end: "2026-11-29", count: 1 },
      // Cut to until.
      { start: "2026-11-30", end: "2026-12-02", count: 0 },
    ]);
  });

  it("cuts the first week to from", () => {
    expect(
      newPerWeek(started("2026-12-10", "2026-12-15"), {
        from: "2026-12-09",
        until: "2026-12-16",
      })
    ).toEqual([
      { start: "2026-12-09", end: "2026-12-13", count: 1 },
      { start: "2026-12-14", end: "2026-12-16", count: 1 },
    ]);
  });

  it("keeps a start after until", () => {
    expect(
      newPerWeek(started("2026-12-14", "2026-12-17"), {
        from: null,
        until: "2026-12-16",
      })
    ).toEqual([{ start: "2026-12-14", end: "2026-12-17", count: 2 }]);
  });
});
