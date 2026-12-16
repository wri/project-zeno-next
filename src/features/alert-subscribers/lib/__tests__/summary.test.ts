import { describe, expect, it } from "vitest";
import { asOfDay, summarize } from "../summary";
import { subscription } from "./fixtures";

describe("summarize", () => {
  it("is all zeros for no subscriptions", () => {
    expect(summarize([], "2026-12-16")).toEqual({
      subscriptions: 0,
      subscribers: 0,
      internalSubscribers: 0,
      externalSubscribers: 0,
      dashboards: 0,
      averagePerSubscriber: 0,
      maxPerSubscriber: 0,
      newLast7Days: 0,
      newLast30Days: 0,
      medianAgeDays: 0,
      oldestAgeDays: 0,
      byDataset: [],
      byAoiType: [],
      topCountries: [],
    });
  });

  it("counts subscribers, dashboards and subscriptions per subscriber", () => {
    const ana = { user_id: "ana", user_email: "ana@wri.org" };
    const bo = { user_id: "bo", user_email: "bo@gmail.com" };
    const cy = { user_id: "cy", user_email: "cy@example.org" };
    const summary = summarize(
      [
        // Ana: two datasets on one dashboard, and a second dashboard.
        subscription("1", { ...ana, dashboard_id: "d1" }),
        subscription("2", {
          ...ana,
          dashboard_id: "d1",
          dataset: "viirs_fire_alerts",
        }),
        subscription("3", { ...ana, dashboard_id: "d2" }),
        subscription("4", { ...bo, dashboard_id: "d3" }),
        subscription("5", { ...cy, dashboard_id: "d4" }),
      ],
      "2026-12-16"
    );
    expect(summary).toMatchObject({
      subscriptions: 5,
      subscribers: 3,
      internalSubscribers: 1,
      externalSubscribers: 2,
      dashboards: 4,
      averagePerSubscriber: 5 / 3,
      maxPerSubscriber: 3,
    });
  });

  it("tallies datasets and area types, most first, ties by label", () => {
    const summary = summarize(
      [
        subscription("1", { aoi_type: "protected_area" }),
        subscription("2", { aoi_type: "custom" }),
        subscription("3", { aoi_type: "admin" }),
        subscription("4", { aoi_type: "custom" }),
        subscription("5", { aoi_type: "river_basin", dataset: "viirs" }),
      ],
      "2026-12-16"
    );
    expect(summary.byAoiType).toEqual([
      { value: "custom", label: "Custom area", count: 2 },
      { value: "admin", label: "Administrative area", count: 1 },
      { value: "protected_area", label: "Protected area", count: 1 },
      { value: "river_basin", label: "river_basin", count: 1 },
    ]);
    expect(summary.byDataset).toEqual([
      { value: "integrated_alerts", label: "Integrated alerts", count: 4 },
      { value: "viirs", label: "viirs", count: 1 },
    ]);
  });

  it("ranks the five countries of administrative areas with most subscriptions", () => {
    const admin = (id: string, aoiId: string) =>
      subscription(id, { aoi_type: "admin", aoi_id: aoiId });
    const summary = summarize(
      [
        admin("1", "BRA.1_1"),
        admin("2", "BRA.2.3_1"),
        admin("3", "BRA"),
        admin("4", "IDN.1_1"),
        admin("5", "IDN.2_1"),
        admin("6", "COD.1_1"),
        admin("7", "PER.1_1"),
        admin("8", "COL.1_1"),
        admin("9", "ARG.1_1"),
        // Not administrative areas, so no country.
        subscription("10", { aoi_type: "protected_area", aoi_id: "BRA.1" }),
        subscription("11", { aoi_type: "custom", aoi_id: "BRA.1" }),
      ],
      "2026-12-16"
    );
    expect(summary.topCountries).toEqual([
      { value: "BRA", label: "BRA", count: 3 },
      { value: "IDN", label: "IDN", count: 2 },
      { value: "ARG", label: "ARG", count: 1 },
      { value: "COD", label: "COD", count: 1 },
      { value: "COL", label: "COL", count: 1 },
    ]);
  });

  it("counts new subscriptions and their age in UTC days to today", () => {
    const started = (id: string, createdAt: string) =>
      subscription(id, { created_at: createdAt });
    const summary = summarize(
      [
        started("1", "2026-12-16T08:00:00"), // today: 0 days
        started("2", "2026-12-10T23:59:59"), // 6 days: the 7th day back
        started("3", "2026-12-09T12:00:00"), // 7 days
        started("4", "2026-11-17T00:00:00"), // 29 days: the 30th day back
        started("5", "2026-11-16T00:00:00"), // 30 days
        started("6", "2026-11-04T10:00:00"), // 42 days
      ],
      "2026-12-16"
    );
    expect(summary).toMatchObject({
      newLast7Days: 2,
      newLast30Days: 4,
      // The middle two of 0, 6, 7, 29, 30, 42.
      medianAgeDays: 18,
      oldestAgeDays: 42,
    });
  });

  it("takes the middle age of an odd count", () => {
    const summary = summarize(
      [
        subscription("1", { created_at: "2026-12-16T00:00:10" }),
        subscription("2", { created_at: "2026-12-13T00:00:00" }),
        subscription("3", { created_at: "2026-12-01T00:00:00" }),
      ],
      "2026-12-16"
    );
    expect(summary.medianAgeDays).toBe(3);
    expect(summary.oldestAgeDays).toBe(15);
    expect(summary.newLast7Days).toBe(2);
  });
});

describe("asOfDay", () => {
  const now = Date.UTC(2026, 11, 16, 9);

  it("is today when every subscription started earlier", () => {
    expect(
      asOfDay([subscription("1", { created_at: "2026-12-15T08:00:00" })], now)
    ).toBe("2026-12-16");
  });

  it("is the newest start day when one is after today", () => {
    expect(
      asOfDay(
        [
          subscription("1", { created_at: "2026-12-15T08:00:00" }),
          subscription("2", { created_at: "2026-12-17T00:00:10" }),
        ],
        now
      )
    ).toBe("2026-12-17");
  });
});
