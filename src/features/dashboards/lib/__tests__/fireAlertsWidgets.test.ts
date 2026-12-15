import { describe, expect, it } from "vitest";

import { englishT } from "@/src/shared/lib/i18n";
import {
  FireAlertsListResponseSchema,
  toFireAlertsList,
} from "../../api/fire-alerts";
import {
  FIRE_ALERTS_LIST_WIRE,
  FIRE_ALERTS_TILE_URL,
  FIRE_ALERTS_WIDGET_CONFIG,
} from "../../api/__tests__/fixtures";
import { rowsInRange } from "../alertsWidgets";
import {
  FIRE_ALERTS_DEFAULT_CHIP,
  FIRE_ALERTS_PRESETS,
  FIRE_ALERTS_SELECTABLE_DAYS,
  FIRE_TIERS,
  fireAlertsCsv,
  fireAlertsMapLayer,
  fireAlertsPeriod,
  fireAlertsWidgetSpec,
  fireChipRange,
  fireRowsSummary,
  formatDetections,
  rowDetections,
  type FireAlertsWidgetSpec,
} from "../fireAlertsWidgets";

const list = toFireAlertsList(
  FireAlertsListResponseSchema.parse(FIRE_ALERTS_LIST_WIRE)
);

const config = (overrides: Record<string, unknown> = {}) => ({
  ...FIRE_ALERTS_WIDGET_CONFIG,
  ...overrides,
});

const dataset = FIRE_ALERTS_WIDGET_CONFIG.dataset as Record<string, unknown>;

describe("fireAlertsWidgetSpec", () => {
  it("parses a config into the area, the VIIRS layer and the dataset's name", () => {
    const spec = fireAlertsWidgetSpec(config());
    expect(spec).toEqual({
      aoi: {
        source: "gadm",
        srcId: "BRA.16.137_2",
        subtype: "district-county",
        name: "Guarapuava",
      },
      layer: expect.objectContaining({
        kind: "dataset",
        tileUrl: FIRE_ALERTS_TILE_URL,
        datasetId: 13,
        startDate: "2026-11-30",
        endDate: "2026-12-13",
      }),
      datasetName: "VIIRS fire alerts",
    });
    expect(spec).not.toHaveProperty("titleOverride");
  });

  it("keeps the owner's title override for the card to show", () => {
    expect(
      fireAlertsWidgetSpec(config({ title: "Fires near the reserve" }))
        ?.titleOverride
    ).toBe("Fires near the reserve");
  });

  it("takes the dashboard's area name when the config has none", () => {
    const alerts = {
      aoi: { source: "gadm", src_id: "BRA.16.137_2", subtype: "district" },
      days: 14,
    };
    expect(fireAlertsWidgetSpec(config({ alerts }), "Paraná")?.aoi.name).toBe(
      "Paraná"
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ["no area identity", { alerts: { aoi: { source: "gadm" }, days: 14 } }],
    ["no layer snapshot", { dataset: undefined }],
    ["no tile URL", { dataset: { ...dataset, tile_url: "" } }],
    ["no dataset name", { dataset: { ...dataset, dataset_name: undefined } }],
  ])("returns null for a config with %s", (_case, overrides) => {
    expect(fireAlertsWidgetSpec(config(overrides))).toBeNull();
  });
});

describe("fireAlertsPeriod", () => {
  it("is the days the data keeps to the last complete day, both ends counted", () => {
    const period = fireAlertsPeriod("2026-12-13");
    expect(period).toEqual({ start: "2025-12-15", end: "2026-12-13" });
    // 364 days: the 365 the data keeps, less its newest, incomplete day.
    expect(FIRE_ALERTS_SELECTABLE_DAYS).toBe(364);
  });
});

describe("fire chips", () => {
  it("offers the week and the two weeks, shortest first, with the chart's labels", () => {
    expect(
      FIRE_ALERTS_PRESETS.map(({ value, labelKey }) => [
        value,
        englishT(labelKey),
      ])
    ).toEqual([
      ["last-week", "Last week"],
      ["last-2-weeks", "Last 2 weeks"],
    ]);
    expect(FIRE_ALERTS_DEFAULT_CHIP).toBe("last-2-weeks");
  });

  it("counts each chip back from the last complete day, both ends counted", () => {
    expect(fireChipRange("last-week", "2026-12-13")).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    // The template's period: the list's default window.
    expect(fireChipRange("last-2-weeks", "2026-12-13")).toEqual(list.window);
  });

  it("clamps a custom range at both ends into the data and orders it", () => {
    expect(
      fireChipRange("custom", "2026-12-13", {
        start: "2025-01-01",
        end: "2027-01-01",
      })
    ).toEqual({ start: "2025-12-15", end: "2026-12-13" });
    expect(
      fireChipRange("custom", "2026-12-13", {
        start: "2026-12-10",
        end: "2026-12-01",
      })
    ).toEqual({ start: "2026-12-01", end: "2026-12-10" });
  });
});

describe("confidence and figures", () => {
  it("counts every detection under All and the high confidence ones under High", () => {
    expect(englishT(FIRE_TIERS.all.labelKey)).toBe("All");
    expect(englishT(FIRE_TIERS.high.labelKey)).toBe("High");
    expect(rowDetections(list.rows[0], "all")).toBe(15);
    expect(rowDetections(list.rows[0], "high")).toBe(2);
  });

  it("keeps a day without detections as a day, not as a day with detections", () => {
    expect(fireRowsSummary(list.rows, "all")).toEqual({
      days: 14,
      daysWithDetections: 9,
      detections: 90,
    });
    expect(fireRowsSummary(list.rows, "high")).toEqual({
      days: 14,
      daysWithDetections: 6,
      detections: 17,
    });
    const lastWeek = rowsInRange(
      list.rows,
      fireChipRange("last-week", list.latestAlertDate)
    );
    expect(fireRowsSummary(lastWeek, "all")).toEqual({
      days: 7,
      daysWithDetections: 5,
      detections: 59,
    });
    expect(fireRowsSummary(lastWeek, "high")).toEqual({
      days: 7,
      daysWithDetections: 3,
      detections: 9,
    });
  });

  it("formats a count in the app's language", () => {
    expect(formatDetections(12345, "en")).toBe("12,345");
    expect(formatDetections(0, "en")).toBe("0");
  });
});

describe("fireAlertsMapLayer", () => {
  const spec = fireAlertsWidgetSpec(config()) as FireAlertsWidgetSpec;

  it("dates the snapshot's undated tiles to its own period until a range is on show", () => {
    const layer = fireAlertsMapLayer(spec, "all");
    expect(layer.tileUrl).toBe(
      `${FIRE_ALERTS_TILE_URL}?start_date=2026-11-30&end_date=2026-12-13`
    );
  });

  it("dates the tiles to the period on show", () => {
    const layer = fireAlertsMapLayer(spec, "all", {
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(layer.tileUrl).toBe(
      `${FIRE_ALERTS_TILE_URL}?start_date=2026-12-07&end_date=2026-12-13`
    );
    expect(layer.startDate).toBe("2026-12-07");
    expect(layer.endDate).toBe("2026-12-13");
  });

  it("draws only the high confidence detections under High, and all of them again under All", () => {
    const range = { start: "2026-12-07", end: "2026-12-13" };
    expect(fireAlertsMapLayer(spec, "high", range).tileUrl).toBe(
      `${FIRE_ALERTS_TILE_URL}?start_date=2026-12-07&end_date=2026-12-13&high_confidence_only=true`
    );
    expect(fireAlertsMapLayer(spec, "all", range).tileUrl).not.toContain(
      "high_confidence_only"
    );
  });
});

describe("fireAlertsCsv", () => {
  const week = rowsInRange(list.rows, {
    start: "2026-12-11",
    end: "2026-12-13",
  });

  it("holds the day and the columns each choice shows, the quiet days at zero", () => {
    expect(fireAlertsCsv(week, "all").split("\n")).toEqual([
      "alert_date,low,nominal,high,total",
      "2026-12-13,3,10,2,15",
      "2026-12-12,0,0,0,0",
      "2026-12-11,1,4,0,5",
    ]);
    expect(fireAlertsCsv(week, "high").split("\n")).toEqual([
      "alert_date,high",
      "2026-12-13,2",
      "2026-12-12,0",
      "2026-12-11,0",
    ]);
  });

  it("is the header alone without rows", () => {
    expect(fireAlertsCsv([], "all")).toBe("alert_date,low,nominal,high,total");
  });
});
