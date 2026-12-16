import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "../filter-subscriptions";
import { newPerWeek } from "../new-per-week";
import { subscription } from "./fixtures";

const started = (...days: string[]) =>
  days.map((day, i) =>
    subscription(String(i), { created_at: `${day}T12:00:00` })
  );

const TODAY = "2026-12-16";

// Mondays: 2026-11-02, 11-09, 11-16, 11-23, 11-30, 12-07 and 12-14.
describe("newPerWeek", () => {
  it("shows the last 6 weeks to today when no dates are set", () => {
    expect(
      newPerWeek(
        // 2026-11-04 is before the 6 weeks, so it is not counted.
        started("2026-11-04", "2026-11-10", "2026-11-15", "2026-12-15"),
        NO_FILTERS,
        TODAY
      )
    ).toEqual({
      period: { start: "2026-11-09", end: TODAY },
      startsByDefault: true,
      weeks: [
        { start: "2026-11-09", end: "2026-11-15", count: 2 },
        { start: "2026-11-16", end: "2026-11-22", count: 0 },
        { start: "2026-11-23", end: "2026-11-29", count: 0 },
        { start: "2026-11-30", end: "2026-12-06", count: 0 },
        { start: "2026-12-07", end: "2026-12-13", count: 0 },
        // Cut to today.
        { start: "2026-12-14", end: TODAY, count: 1 },
      ],
    });
  });

  it("shows 6 weeks of zeros with no subscriptions", () => {
    const { weeks } = newPerWeek([], NO_FILTERS, TODAY);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.count === 0)).toBe(true);
  });

  it("matches the from and to dates, cutting the first and last week", () => {
    expect(
      newPerWeek(
        started("2026-11-04", "2026-11-25", "2026-12-02"),
        { subscribedFrom: "2026-11-04", subscribedTo: "2026-12-02" },
        TODAY
      )
    ).toEqual({
      period: { start: "2026-11-04", end: "2026-12-02" },
      startsByDefault: false,
      weeks: [
        { start: "2026-11-04", end: "2026-11-08", count: 1 },
        { start: "2026-11-09", end: "2026-11-15", count: 0 },
        { start: "2026-11-16", end: "2026-11-22", count: 0 },
        { start: "2026-11-23", end: "2026-11-29", count: 1 },
        { start: "2026-11-30", end: "2026-12-02", count: 1 },
      ],
    });
  });

  it("caps a to date after today at today", () => {
    const { period, weeks } = newPerWeek(
      started("2026-12-15"),
      { subscribedFrom: "2026-12-14", subscribedTo: "2027-01-31" },
      TODAY
    );
    expect(period).toEqual({ start: "2026-12-14", end: TODAY });
    expect(weeks).toEqual([{ start: "2026-12-14", end: TODAY, count: 1 }]);
  });

  it("shows the 6 weeks to the to date when no from date is set", () => {
    const { period, startsByDefault, weeks } = newPerWeek(
      [],
      { subscribedFrom: null, subscribedTo: "2026-12-02" },
      TODAY
    );
    expect(period).toEqual({ start: "2026-10-26", end: "2026-12-02" });
    expect(startsByDefault).toBe(true);
    expect(weeks).toHaveLength(6);
    expect(weeks[5]).toEqual({
      start: "2026-11-30",
      end: "2026-12-02",
      count: 0,
    });
  });

  it("gives one week when the from and to dates are in the same week", () => {
    expect(
      newPerWeek(
        started("2026-12-15"),
        { subscribedFrom: "2026-12-15", subscribedTo: TODAY },
        TODAY
      ).weeks
    ).toEqual([{ start: "2026-12-15", end: TODAY, count: 1 }]);
  });
});
