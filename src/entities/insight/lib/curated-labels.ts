import type { MessageKey } from "@/src/shared/lib/i18n";

import type { InsightWidget } from "../model/insight-widget";
import { CURATED_COLUMNS } from "./curated-columns";
import { isCuratedWidget } from "./is-curated-insight";

interface NamedParts {
  /** The chart these names belong to. */
  /** An older insight's chart can share the axis but not the series' order. */
  type: InsightWidget["type"];
  xAxis: string;
  /** The names, in the order the backend's generator always writes them. */
  names: readonly MessageKey[];
}

/**
 * The curated charts whose series or categories the backend names itself
 * (project-zeno `src/api/services/charts/`, `label_series` and
 * `label_fields`). It writes the names in the profile's language, not the one
 * on show, and sends no key with them, so each is known by its position.
 */
const NAMED_SERIES: readonly NamedParts[] = [
  {
    type: "stacked-bar",
    xAxis: "alert_date",
    names: [
      // The map legend's own words, so the chart and the map agree.
      "datasets.integratedAlerts.legend.highest",
      "datasets.integratedAlerts.legend.high",
      "datasets.integratedAlerts.legend.low",
    ],
  },
  {
    type: "stacked-bar",
    xAxis: "tree_cover_loss_year",
    names: [
      "analysis.series.otherTreeCover",
      "datasets.naturalLands.legend.naturalForest",
    ],
  },
];

const NAMED_CATEGORIES: readonly NamedParts[] = [
  {
    type: "bar",
    xAxis: "flux",
    names: [
      "analysis.series.grossEmissions",
      "analysis.series.grossRemovals",
      "analysis.flux.net",
    ],
  },
  {
    type: "pie",
    xAxis: "cause",
    names: ["analysis.series.fires", "analysis.series.otherCauses"],
  },
];

type Row = Record<string, unknown>;

const namesFor = (
  charts: readonly NamedParts[],
  widget: InsightWidget,
  count: number
): readonly MessageKey[] | undefined =>
  charts.find(
    ({ type, xAxis, names }) =>
      type === widget.type && xAxis === widget.xAxis && names.length === count
  )?.names;

/**
 * A curated widget with the names the backend gave its series or categories
 * put in the language on show. Any other widget comes back as it is.
 */
export function withCuratedLabels(
  widget: InsightWidget,
  t: (key: MessageKey) => string
): InsightWidget {
  if (!isCuratedWidget(widget) || !Array.isArray(widget.data)) return widget;
  const rows = widget.data as Row[];

  const series = widget.seriesFields ?? [];
  // A series that is a column has its name in CURATED_COLUMNS.
  const seriesNames = series.some((field) => field in CURATED_COLUMNS)
    ? undefined
    : namesFor(NAMED_SERIES, widget, series.length);
  if (seriesNames) {
    const shown = new Map(series.map((s, i) => [s, t(seriesNames[i])]));
    const rename = <T>(record: Record<string, T>): Record<string, T> =>
      Object.fromEntries(
        Object.entries(record).map(([key, v]) => [shown.get(key) ?? key, v])
      );
    return {
      ...widget,
      seriesFields: [...shown.values()],
      data: rows.map(rename),
      ...(widget.colorMap && { colorMap: rename(widget.colorMap) }),
    };
  }

  const categoryNames = namesFor(NAMED_CATEGORIES, widget, rows.length);
  if (categoryNames) {
    return {
      ...widget,
      data: rows.map((row, i) => ({
        ...row,
        [widget.xAxis]: t(categoryNames[i]),
      })),
    };
  }

  return widget;
}
