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
  FIRE_ALERTS_CHIP_KEYS,
  FIRE_ALERTS_SELECTABLE_DAYS,
  FIRE_TIERS,
  fireAlertsCsv,
  fireAlertsHeadline,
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
        startDate: "2026-11-14",
        endDate: "2026-12-13",
      }),
      dataset: { id: 13, name: "VIIRS fire alerts" },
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
      days: 30,
    };
    expect(fireAlertsWidgetSpec(config({ alerts }), "Paraná")?.aoi.name).toBe(
      "Paraná"
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ["no area identity", { alerts: { aoi: { source: "gadm" }, days: 30 } }],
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
  it("offers the new day and the 30 days, in that order, as the integrated list does", () => {
    expect(
      Object.entries(FIRE_ALERTS_CHIP_KEYS).map(([value, key]) => [
        value,
        englishT(key),
      ])
    ).toEqual([
      ["new-day", "New detections"],
      ["last-30-days", "Last 30 days"],
    ]);
  });

  it("makes New detections the latest full day and Last 30 days the backend's default period", () => {
    expect(fireChipRange("new-day", list)).toEqual({
      start: "2026-12-13",
      end: "2026-12-13",
    });
    expect(fireChipRange("last-30-days", list)).toEqual(list.window);
  });

  it("clamps a custom range at both ends into the data and orders it", () => {
    expect(
      fireChipRange("custom", list, {
        start: "2025-01-01",
        end: "2027-01-01",
      })
    ).toEqual({ start: "2025-12-15", end: "2026-12-13" });
    expect(
      fireChipRange("custom", list, {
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
      days: 30,
      daysWithDetections: 17,
      detections: 150,
    });
    expect(fireRowsSummary(list.rows, "high")).toEqual({
      days: 30,
      daysWithDetections: 13,
      detections: 30,
    });
    const quietDay = rowsInRange(list.rows, {
      start: "2026-12-12",
      end: "2026-12-12",
    });
    expect(fireRowsSummary(quietDay, "all")).toEqual({
      days: 1,
      daysWithDetections: 0,
      detections: 0,
    });
  });

  it("heads the list with the new day and the 30 days to it, in the choice on show", () => {
    expect(fireAlertsHeadline(list, "all")).toEqual({
      newDay: {
        detections: 15,
        range: { start: "2026-12-13", end: "2026-12-13" },
      },
      since: {
        detections: 150,
        range: { start: "2026-11-14", end: "2026-12-13" },
      },
    });
    const high = fireAlertsHeadline(list, "high");
    expect(high.newDay.detections).toBe(2);
    expect(high.since.detections).toBe(30);
  });

  it("counts only the 30 days in the headline when a custom range fetched more", () => {
    const wider = toFireAlertsList(
      FireAlertsListResponseSchema.parse({
        ...FIRE_ALERTS_LIST_WIRE,
        start_date: "2026-11-13",
        rows: [
          ...FIRE_ALERTS_LIST_WIRE.rows,
          { alert_date: "2026-11-13", low: 9, nominal: 9, high: 9, total: 27 },
        ],
      })
    );
    expect(fireAlertsHeadline(wider, "all").since.detections).toBe(150);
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
      `${FIRE_ALERTS_TILE_URL}?start_date=2026-11-14&end_date=2026-12-13`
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
  const lastThreeDays = rowsInRange(list.rows, {
    start: "2026-12-11",
    end: "2026-12-13",
  });

  it("holds the day, the columns each choice shows and the new-day flag, the quiet days at zero", () => {
    expect(fireAlertsCsv(lastThreeDays, "all").split("\n")).toEqual([
      "alert_date,low,nominal,high,total,new",
      "2026-12-13,3,10,2,15,true",
      "2026-12-12,0,0,0,0,false",
      "2026-12-11,1,4,0,5,false",
    ]);
    expect(fireAlertsCsv(lastThreeDays, "high").split("\n")).toEqual([
      "alert_date,high,new",
      "2026-12-13,2,true",
      "2026-12-12,0,false",
      "2026-12-11,0,false",
    ]);
  });

  it("is the header alone without rows", () => {
    expect(fireAlertsCsv([], "all")).toBe(
      "alert_date,low,nominal,high,total,new"
    );
  });
});
