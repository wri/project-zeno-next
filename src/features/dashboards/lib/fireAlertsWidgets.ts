import type { AnalyzedDataset } from "@/src/entities/insight";
import { rowsToCsv } from "@/src/shared/lib/csv";
import type { Locale, MessageKey } from "@/src/shared/lib/i18n";
import { shiftIsoDate, type DateRange } from "@/src/shared/lib/iso-date";
import { formatNumber } from "@/src/shared/lib/number-format";
import { alertsChartRange } from "./alertsChart";
import {
  alertsWidgetBase,
  rowsInRange,
  sinceRange,
  type AlertsAoi,
  type AlertsWidgetBase,
} from "./alertsWidgets";
import {
  str,
  withTileDates,
  withTileParam,
  type MapWidgetLayer,
} from "./mapWidgets";

/**
 * The `widget_type: "fire_alerts"` widget (PZB-1756): a live list of VIIRS
 * fire alert days beside the fire alerts map, both driven by one date range.
 * This module is the pure half: the config parser, the normalised list shape
 * the API adapter produces, and the string-dated period arithmetic. Dates are
 * ISO `YYYY-MM-DD` strings throughout, as in `alertsWidgets`.
 */

/** A `widget_type: "fire_alerts"` config, parsed and settled. */
export type FireAlertsWidgetSpec = Omit<AlertsWidgetBase, "snapshot"> & {
  /** The dataset as the snapshot names it, for the caption and the DATA chip. */
  dataset: AnalyzedDataset;
};

/** One day of fire alerts: detections per confidence level, and all of them. */
export interface FireAlertDay {
  date: string;
  low: number;
  nominal: number;
  high: number;
  total: number;
  /** The new day, the latest full day in the data (set by the adapter, never recomputed here). */
  isNew: boolean;
}

/** The detections a day counts: per confidence level, and all of them. */
type FireCount = keyof Omit<FireAlertDay, "date" | "isNew">;

/** `POST /api/fire-alerts/list`, normalised by `api/fire-alerts.ts::toFireAlertsList`. */
export interface FireAlertsList {
  /**
   * The last complete day in the data: what the chips count back from, the
   * last day a custom range may reach and the "alerts to" date.
   */
  latestAlertDate: string;
  /** The window the rows cover: the request's dates after the backend clamped them. */
  window: DateRange;
  /**
   * The new detections' range: the latest full day alone. The data moves
   * once a day, so "new" is a day, as the daily fires email counts it, where
   * the integrated alerts' is a week.
   */
  newDay: DateRange;
  /** Every day of the window, newest first; a day without detections is zero. */
  rows: FireAlertDay[];
}

/**
 * Parses a fire alerts widget's config into a renderable spec, or null when
 * it cannot be rendered (see `alertsWidgetBase`, or a snapshot without its
 * dataset's name).
 */
export function fireAlertsWidgetSpec(
  config: Record<string, unknown>,
  fallbackAreaName?: string
): FireAlertsWidgetSpec | null {
  const base = alertsWidgetBase(config, fallbackAreaName);
  if (!base) return null;
  const { snapshot, ...shared } = base;
  const name = str(snapshot.dataset_name);
  if (!name) return null;
  return { ...shared, dataset: { id: base.layer.datasetId, name } };
}

// ── Dates ──────────────────────────────────────────────────────────────────

/**
 * The days of fire alerts a list can show, to the last complete day. The data
 * keeps 365 days to its newest day, which is still filling up and left out,
 * and the backend raises an earlier start to the first of them (project-zeno
 * `src/api/services/fire_alerts_list.py`, `first_kept`). The response's own
 * dates stay the record of what the rows cover.
 */
export const FIRE_ALERTS_SELECTABLE_DAYS = 364;

/** The first and last day a fire alerts period may cover. */
export function fireAlertsPeriod(latestAlertDate: string): DateRange {
  return {
    start: shiftIsoDate(latestAlertDate, -(FIRE_ALERTS_SELECTABLE_DAYS - 1)),
    end: latestAlertDate,
  };
}

/** The period chips, as the integrated alerts list's: the new day, the 30 days to it, and Custom. */
export type FireAlertsChip = "new-day" | "last-30-days" | "custom";

/** The preset chips in words, in the toolbar's order; Custom follows. */
export const FIRE_ALERTS_CHIP_KEYS: Record<
  Exclude<FireAlertsChip, "custom">,
  MessageKey
> = {
  "new-day": "dashboards.fireAlertsList.chip.new",
  "last-30-days": "dashboards.alertsChart.last30Days",
};

/**
 * The inclusive range a chip stands for: the new day, the 30 days to the
 * last complete day (the backend's default period, so both presets filter
 * the rows of the first fetch), or a custom range clamped at both ends into
 * `fireAlertsPeriod` and ordered.
 */
export function fireChipRange(
  chip: FireAlertsChip,
  list: Pick<FireAlertsList, "latestAlertDate" | "newDay">,
  custom?: DateRange
): DateRange {
  switch (chip) {
    case "new-day":
      return { ...list.newDay };
    case "last-30-days":
      return sinceRange(list.latestAlertDate);
    case "custom":
      return alertsChartRange(
        "custom",
        fireAlertsPeriod(list.latestAlertDate),
        custom
      );
  }
}

// ── New fires ──────────────────────────────────────────────────────────────

/**
 * Whether the fire alerts list takes the area (project-zeno
 * `FIRE_ALERTS_SUBTYPES`). Wider than the areas the template is offered for.
 */
export function hasFireAlertsData(aoi: { subtype: string }): boolean {
  return [
    "country",
    "state-province",
    "district-county",
    "custom-area",
  ].includes(aoi.subtype);
}

/**
 * The dashboard's new fires, as the alerts banner and the dashboards list
 * count them: high and nominal confidence detections in the 7 days to the
 * latest one. Wider than the list's one-day `newDay`.
 */
export function newWeekFires(list: FireAlertsList): {
  count: number;
  startDate: string;
  endDate: string;
} {
  const endDate = list.latestAlertDate;
  const startDate = shiftIsoDate(endDate, -6);
  const count = rowsInRange(list.rows, {
    start: startDate,
    end: endDate,
  }).reduce((sum, row) => sum + row.nominal + row.high, 0);
  return { count, startDate, endDate };
}

// ── Confidence ─────────────────────────────────────────────────────────────

/**
 * The confidence choices: every detection, or the high confidence ones only.
 * These are the two the tiles can draw (`high_confidence_only`), so the list
 * and the map always agree.
 */
export type FireAlertsConfidence = "all" | "high";

/**
 * What each choice counts (the row field), its name, and the count columns it
 * shows in the table and in the CSV alike (every level and the total, or High
 * alone), in the toggle's order.
 */
export const FIRE_TIERS: Record<
  FireAlertsConfidence,
  {
    field: "total" | "high";
    labelKey: MessageKey;
    columns: readonly { field: FireCount; labelKey: MessageKey }[];
  }
> = {
  all: {
    field: "total",
    labelKey: "dashboards.alertsList.tier.all",
    columns: [
      { field: "low", labelKey: "dashboards.fireAlertsList.column.low" },
      {
        field: "nominal",
        labelKey: "dashboards.fireAlertsList.column.nominal",
      },
      { field: "high", labelKey: "dashboards.fireAlertsList.column.high" },
      { field: "total", labelKey: "dashboards.fireAlertsList.column.total" },
    ],
  },
  high: {
    field: "high",
    labelKey: "dashboards.alertsList.tier.high",
    columns: [
      { field: "high", labelKey: "dashboards.fireAlertsList.column.high" },
    ],
  },
};

/** The detections a day counts under the choice on show. */
export function rowDetections(
  row: FireAlertDay,
  confidence: FireAlertsConfidence
): number {
  return row[FIRE_TIERS[confidence].field];
}

/**
 * The figures of the rows on show, in the choice on show: the days, the days
 * with detections and the detections. A day without detections is a result,
 * so it stays a day; it is not a day with detections.
 */
export function fireRowsSummary(
  rows: readonly FireAlertDay[],
  confidence: FireAlertsConfidence
): { days: number; daysWithDetections: number; detections: number } {
  const counts = rows.map((row) => rowDetections(row, confidence));
  return {
    days: rows.length,
    daysWithDetections: counts.filter((count) => count > 0).length,
    detections: counts.reduce((sum, count) => sum + count, 0),
  };
}

/**
 * The headline over the list, as the integrated alerts list's: the new
 * day's detections, and the detections of the 30 days to it. Both in the
 * choice on show, and fixed whatever the chip.
 */
export interface FireAlertsHeadline {
  newDay: { detections: number; range: DateRange };
  since: { detections: number; range: DateRange };
}

export function fireAlertsHeadline(
  list: FireAlertsList,
  confidence: FireAlertsConfidence
): FireAlertsHeadline {
  const since = sinceRange(list.latestAlertDate);
  const detections = (rows: readonly FireAlertDay[]) =>
    fireRowsSummary(rows, confidence).detections;
  return {
    newDay: {
      detections: detections(list.rows.filter((row) => row.isNew)),
      range: list.newDay,
    },
    since: {
      detections: detections(rowsInRange(list.rows, since)),
      range: since,
    },
  };
}

/** A count of detections in the app's language: "1,234". */
export function formatDetections(count: number, locale: Locale): string {
  return formatNumber(count, {}, locale);
}

// ── Download ───────────────────────────────────────────────────────────────

/**
 * The rows on show as CSV, headed with the API's field names as the
 * integrated alerts CSV is: the day, the columns the table shows for the
 * choice on show, and the new-day flag. A day without detections stays a
 * row of zeros.
 */
export function fireAlertsCsv(
  rows: readonly FireAlertDay[],
  confidence: FireAlertsConfidence
): string {
  return rowsToCsv(
    rows.map(({ date, isNew, ...counts }) => ({
      alert_date: date,
      ...counts,
      new: isNew,
    })),
    [
      "alert_date",
      ...FIRE_TIERS[confidence].columns.map(({ field }) => field),
      "new",
    ]
  );
}

// ── Map ────────────────────────────────────────────────────────────────────

/**
 * The map pane's layer: the fire alerts dated to the period on show, else to
 * the snapshot's own period (its tile URL carries no dates), and under High
 * only the high confidence detections, as the list counts them.
 */
export function fireAlertsMapLayer(
  spec: FireAlertsWidgetSpec,
  confidence: FireAlertsConfidence,
  range?: DateRange
): MapWidgetLayer {
  const { layer } = spec;
  const period =
    range ??
    (layer.startDate && layer.endDate
      ? { start: layer.startDate, end: layer.endDate }
      : undefined);
  const dated = period ? withTileDates(layer, period) : layer;
  return confidence === "high"
    ? {
        ...dated,
        tileUrl: withTileParam(dated.tileUrl, "high_confidence_only", "true"),
      }
    : dated;
}
