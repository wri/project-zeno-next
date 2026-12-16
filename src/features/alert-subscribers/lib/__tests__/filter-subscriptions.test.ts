import { describe, expect, it } from "vitest";
import {
  NO_FILTERS,
  filterSubscriptions,
  hasFilters,
  optionsOf,
  type SubscriptionFilters,
} from "../filter-subscriptions";
import { subscription } from "./fixtures";

const subscriptions = [
  subscription("1", {
    user_email: "ana@wri.org",
    aoi_type: "admin",
    aoi_id: "BRA.1.2_1",
    dashboard_id: "4d2e9a10-0000-4000-8000-000000000001",
    user_id: "u-ana-1f3a",
    created_at: "2026-11-04T09:00:00",
  }),
  subscription("2", {
    user_email: "bo@gmail.com",
    aoi_type: "protected_area",
    aoi_id: "555512345",
    dashboard_id: "7b3c0e21-0000-4000-8000-000000000002",
    created_at: "2026-11-20T23:59:59",
  }),
  subscription("3", {
    user_email: "cy@example.org",
    aoi_type: "custom",
    aoi_id: "8a1f6a2e",
    dataset: "viirs_fire_alerts",
    dashboard_id: "9c8d7e6f-0000-4000-8000-000000000003",
    created_at: "2026-12-01T00:00:00",
  }),
];

const ids = (f: Partial<SubscriptionFilters>) =>
  filterSubscriptions(subscriptions, { ...NO_FILTERS, ...f }).map((s) => s.id);

describe("filterSubscriptions", () => {
  it.each<[string, Partial<SubscriptionFilters>, string[]]>([
    ["no filter keeps every row", {}, ["sub-1", "sub-2", "sub-3"]],
    ["search by email", { query: "BO@gmail" }, ["sub-2"]],
    ["search by area ID", { query: "bra.1" }, ["sub-1"]],
    ["search by user ID", { query: "U-ANA-1F" }, ["sub-1"]],
    ["search by dashboard ID", { query: "9c8d7e6f" }, ["sub-3"]],
    ["search ignores surrounding spaces", { query: "  ana  " }, ["sub-1"]],
    ["search matching nothing", { query: "zzz" }, []],
    ["internal", { audience: "internal" }, ["sub-1"]],
    ["external", { audience: "external" }, ["sub-2", "sub-3"]],
    ["area type", { aoiType: "protected_area" }, ["sub-2"]],
    ["dataset", { dataset: "viirs_fire_alerts" }, ["sub-3"]],
    ["country", { country: "BRA" }, ["sub-1"]],
    ["country excludes rows without one", { country: "IDN" }, []],
    // Both bounds count their own day.
    ["subscribed from", { subscribedFrom: "2026-11-20" }, ["sub-2", "sub-3"]],
    ["subscribed to", { subscribedTo: "2026-11-20" }, ["sub-1", "sub-2"]],
    [
      "subscribed from and to the same day",
      { subscribedFrom: "2026-11-20", subscribedTo: "2026-11-20" },
      ["sub-2"],
    ],
    [
      "filters combine",
      { audience: "external", dataset: "integrated_alerts" },
      ["sub-2"],
    ],
  ])("%s", (_, filters, expected) => {
    expect(ids(filters)).toEqual(expected);
  });
});

describe("hasFilters", () => {
  it.each<[Partial<SubscriptionFilters>, boolean]>([
    [{}, false],
    [{ query: "   " }, false],
    [{ query: "ana" }, true],
    [{ audience: "internal" }, true],
    [{ aoiType: "admin" }, true],
    [{ dataset: "integrated_alerts" }, true],
    [{ country: "BRA" }, true],
    [{ subscribedFrom: "2026-11-20" }, true],
    [{ subscribedTo: "2026-11-20" }, true],
  ])("%j is %s", (f, expected) => {
    expect(hasFilters({ ...NO_FILTERS, ...f })).toBe(expected);
  });
});

describe("optionsOf", () => {
  it("lists each value once, sorted by label", () => {
    expect(
      optionsOf([
        { value: "protected_area", label: "Protected area" },
        { value: "admin", label: "Administrative area" },
        { value: "protected_area", label: "Protected area" },
        { value: "river_basin", label: "river_basin" },
      ])
    ).toEqual([
      { value: "admin", label: "Administrative area" },
      { value: "protected_area", label: "Protected area" },
      { value: "river_basin", label: "river_basin" },
    ]);
  });
});
