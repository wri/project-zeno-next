import type { InsightWidget } from "@/src/entities/insight";
import type { MessageKey } from "@/src/shared/lib/i18n";
import { shiftIsoDate, type DateRange } from "@/src/shared/lib/iso-date";

import { FIRES_NRT_MONITORING, NRT_MONITORING } from "./analysis-templates";

/**
 * The period pills of the curated integrated alerts chart in a Near
 * real-time monitoring section (PZB-1566): the last 30 days, 2 weeks or week
 * to the latest alert date, or the user's own dates within the chart's
 * period. The backend stores a row for every day of the section's period
 * (the 30 days to the latest alert date, the quiet days with no values), so
 * the chart's first and last rows are that period, and a pill trims the
 * stored rows without a new request. The fire alerts chart of a fires
 * section gets the same pills, those that fit its 14 days (PZB-1756).
 *
 * Every date is an ISO `YYYY-MM-DD` string, compared lexicographically, as
 * in `alertsWidgets`.
 */

export type AlertsChartPill =
  | "last-30-days"
  | "last-2-weeks"
  | "last-week"
  | "custom";

/** A preset pill: the days it covers to the latest alert date, both ends counted. */
interface AlertsChartPreset {
  value: Exclude<AlertsChartPill, "custom">;
  labelKey: MessageKey;
  days: number;
}

/** The preset pills in the toolbar's order. Custom follows them. */
export const ALERTS_CHART_PRESETS: AlertsChartPreset[] = [
  {
    value: "last-30-days",
    labelKey: "dashboards.alertsChart.last30Days",
    days: 30,
  },
  {
    value: "last-2-weeks",
    labelKey: "dashboards.alertsChart.last2Weeks",
    days: 14,
  },
  { value: "last-week", labelKey: "dashboards.alertsChart.lastWeek", days: 7 },
];

/** The days the fires template stores in its chart. */
const FIRES_CHART_DAYS = 14;

/**
 * The templates whose daily alerts chart gets pills, each with the presets
 * that fit the days it stores, the default first.
 */
const PRESETS_BY_TEMPLATE: ReadonlyMap<string, readonly AlertsChartPreset[]> =
  new Map([
    [NRT_MONITORING, ALERTS_CHART_PRESETS],
    [
      FIRES_NRT_MONITORING,
      ALERTS_CHART_PRESETS.filter(({ days }) => days <= FIRES_CHART_DAYS),
    ],
  ]);

/** The presets a template's alerts chart gets, the default first; undefined when it gets none. */
export function alertsChartPresets(
  sectionTemplate: string | undefined
): readonly AlertsChartPreset[] | undefined {
  return sectionTemplate === undefined
    ? undefined
    : PRESETS_BY_TEMPLATE.get(sectionTemplate);
}

const ALERT_DATE = "alert_date";
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether `chart` gets the pills: the daily alerts stacked bar, in a section
 * a template with presets built. An alerts chart from before the stacked
 * bars (a line) keeps its stored period as it is.
 */
export function hasAlertsChartPills(
  chart: InsightWidget,
  sectionTemplate: string | undefined
): boolean {
  return (
    alertsChartPresets(sectionTemplate) !== undefined &&
    chart.type === "stacked-bar" &&
    chart.xAxis === ALERT_DATE &&
    alertsChartPeriod(chart) !== null
  );
}

/** The days the chart covers, its first and last row; null when its rows are not days. */
export function alertsChartPeriod(chart: InsightWidget): DateRange | null {
  const rows = chart.data;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const day = (row: unknown) => {
    const value = (row as Record<string, unknown> | null)?.[chart.xAxis];
    return typeof value === "string" && ISO_DAY.test(value) ? value : null;
  };
  const start = day(rows[0]);
  const end = day(rows[rows.length - 1]);
  return start && end ? { start, end } : null;
}

/**
 * The range a pill shows, inside `period`: a preset counts back from the
 * period's last day, the latest alert date; a custom range is clamped into
 * the period and ordered (the whole period until one is given).
 */
export function alertsChartRange(
  pill: AlertsChartPill,
  period: DateRange,
  custom?: DateRange
): DateRange {
  const clamp = (iso: string) =>
    iso < period.start ? period.start : iso > period.end ? period.end : iso;
  if (pill === "custom") {
    const start = clamp(custom?.start ?? period.start);
    const end = clamp(custom?.end ?? period.end);
    return start <= end ? { start, end } : { start: end, end: start };
  }
  const { days } = ALERTS_CHART_PRESETS.find(({ value }) => value === pill)!;
  return {
    start: clamp(shiftIsoDate(period.end, -(days - 1))),
    end: period.end,
  };
}

/**
 * Why a custom range cannot be taken, or nothing when it can: a bound
 * `outside` the period (what a date input reports while a year is still
 * being typed, so it is ignored without comment), or an `inverted` range,
 * its end before its start (which the inputs say so about).
 */
export function periodRangeProblem(
  range: DateRange,
  period: DateRange
): "outside" | "inverted" | undefined {
  const inside = (iso: string) => iso >= period.start && iso <= period.end;
  if (!inside(range.start) || !inside(range.end)) return "outside";
  return range.end < range.start ? "inverted" : undefined;
}

/** The rows whose `xAxis` day is in `range`, quiet days included. */
export function rowsInPeriod(
  rows: unknown,
  xAxis: string,
  range: DateRange
): Record<string, unknown>[] {
  if (!Array.isArray(rows)) return [];
  return (rows as Record<string, unknown>[]).filter((row) => {
    const day = row?.[xAxis];
    return typeof day === "string" && day >= range.start && day <= range.end;
  });
}
