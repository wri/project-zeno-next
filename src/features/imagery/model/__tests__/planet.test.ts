import { describe, expect, it } from "vitest";
import {
  PLANET_FIRST_MONTH,
  latestPlanetMonth,
  planetMonthMosaic,
  planetMonthState,
} from "../planet";

// The backend's tile URL for a month (PlanetImageryProvider.get_imagery).
const TILE_URL =
  "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/{z}/{x}/{y}.png?month=2026-03";

describe("latestPlanetMonth", () => {
  it.each([
    // The backend's own cases (test_planet_date_and_coverage_rules).
    ["2026-08-25", "2026-07"],
    ["2026-08-16", "2026-07"],
    ["2026-08-15", "2026-06"],
    ["2026-10-02", "2026-08"],
    ["2026-01-03", "2025-11"],
    // The publish day across year boundaries.
    ["2026-01-15", "2025-11"],
    ["2026-01-16", "2025-12"],
    ["2026-02-15", "2025-12"],
    ["2026-02-16", "2026-01"],
    // A month whose day has no match in the month before.
    ["2026-03-31", "2026-02"],
  ])("on %s is %s", (today, latest) => {
    expect(latestPlanetMonth(today)).toBe(latest);
  });
});

describe("planetMonthState", () => {
  it.each([
    ["2020-08", "2026-12-03", "before_start"],
    [PLANET_FIRST_MONTH, "2026-12-03", "ok"],
    ["2026-10", "2026-12-03", "ok"],
    ["2026-11", "2026-12-15", "not_published"],
    ["2026-11", "2026-12-16", "ok"],
    ["2026-12", "2026-12-16", "not_published"],
    ["2025-12", "2026-01-15", "not_published"],
    ["2025-12", "2026-01-16", "ok"],
  ])("%s on %s is %s", (month, today, state) => {
    expect(planetMonthState(month, today)).toBe(state);
  });
});

describe("planetMonthMosaic", () => {
  it("swaps the month and keeps the tile template", () => {
    expect(planetMonthMosaic(TILE_URL, "2025-06")).toEqual({
      tileUrl:
        "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/{z}/{x}/{y}.png?month=2025-06",
      mosaicId: "planet:2025-06",
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });
  });

  it("keeps the other query parameters", () => {
    expect(
      planetMonthMosaic(
        "https://t.example/{z}/{x}/{y}.png?a=1&month=2026-03&b=2",
        "2026-01"
      ).tileUrl
    ).toBe("https://t.example/{z}/{x}/{y}.png?a=1&month=2026-01&b=2");
  });

  it.each([
    ["2024-02", "2024-02-29"],
    ["2025-02", "2025-02-28"],
    ["2025-12", "2025-12-31"],
  ])("ends %s on %s", (month, endDate) => {
    expect(planetMonthMosaic(TILE_URL, month).endDate).toBe(endDate);
  });

  it("throws for a tile URL with no month", () => {
    expect(() =>
      planetMonthMosaic("https://t.example/{z}/{x}/{y}.png", "2026-01")
    ).toThrow(/no month/);
  });
});
