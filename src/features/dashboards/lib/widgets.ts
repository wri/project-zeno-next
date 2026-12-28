import {
  codeActParts,
  firstChartTitle,
  isCuratedInsight,
  pivotByColorField,
  soleDataset,
  toAnalysisInputs,
  type AnalysisInputs,
  type AnalyzedDataset,
} from "@/src/entities/insight";
import type { InsightWidget } from "@/src/entities/insight";
import { pickChartColors } from "@/app/utils/pickChartColors";
import type { Dashboard, DashboardWidget } from "../api/schemas";
import { widgetContainers } from "../model/dashboard-sections";
import type { PendingInsightWidget } from "../model/pending-insight-widgets-store";

// Chart types the chart widget can render (InsightWidget["type"] minus
// "dataset-card", which never comes from the dashboards API). Unknown types
// fall back to "table" so the data stays visible.
const CHART_TYPES = new Set([
  "line",
  "bar",
  "table",
  "pie",
  "stacked-bar",
  "grouped-bar",
  "area",
  "scatter",
  "stacked-bar-with-line",
  "hierarchical-bar",
]);

export type WidgetSize = "single" | "double";

/**
 * The widget kinds that span both columns until the owner shrinks them: a
 * map, an analysis card with its pager, the alerts and fire alerts lists
 * beside their maps.
 */
const FULL_WIDTH_TYPES = new Set(["insight", "map", "alerts", "fire_alerts"]);

/**
 * A top-level item's column span: its persisted `size` when it has one,
 * else double for the kinds that need the width and single for the rest.
 */
export function topLevelWidgetSize(
  widget: Pick<DashboardWidget, "widget_type" | "config">
): WidgetSize {
  const { size } = widget.config;
  if (size === "single" || size === "double") return size;
  return FULL_WIDTH_TYPES.has(widget.widget_type) ? "double" : "single";
}

/**
 * The full config to PATCH for a size change. The backend replaces config
 * whole (no merge), so presentation keys like default_view/title must ride
 * along.
 */
export function withSize(
  config: Record<string, unknown>,
  size: WidgetSize
): Record<string, unknown> {
  return { ...config, size };
}

/**
 * A chart's manual title override. Charts render as individual cards, so each
 * carries its own rename under `config.titles[chartId]` (mirrors
 * `config.sizes`). Returns undefined when unset/blank so the caller falls back
 * to the chart's own title.
 */
export function chartTitleOverride(
  config: Record<string, unknown>,
  chartId: string
): string | undefined {
  const titles = config.titles;
  if (titles && typeof titles === "object") {
    const own = (titles as Record<string, unknown>)[chartId];
    if (typeof own === "string" && own.trim()) return own;
  }
  return undefined;
}

/**
 * The full config to PATCH for a per-chart rename (config is replaced whole).
 * A blank name clears the override so the card reverts to its default title;
 * the `titles` key is dropped once empty to keep configs tidy.
 */
export function withChartTitle(
  config: Record<string, unknown>,
  chartId: string,
  name: string
): Record<string, unknown> {
  const titles =
    config.titles && typeof config.titles === "object"
      ? { ...(config.titles as Record<string, unknown>) }
      : {};
  const trimmed = name.trim();
  if (trimmed) titles[chartId] = trimmed;
  else delete titles[chartId];

  const out = { ...config };
  if (Object.keys(titles).length > 0) out.titles = titles;
  else delete out.titles;
  return out;
}

/**
 * The full config to PATCH for a single-card widget rename (map / imagery),
 * whose title lives under `config.title` — the override `mapWidgetLayer`
 * already reads. A blank name clears it (reverts to the default label).
 */
export function withWidgetTitle(
  config: Record<string, unknown>,
  name: string
): Record<string, unknown> {
  const trimmed = name.trim();
  const out = { ...config };
  if (trimmed) out.title = trimmed;
  else delete out.title;
  return out;
}

/**
 * The full config to PATCH for a text-widget edit (config is replaced whole).
 * Stores the markdown body under `config.text` — the key `widgetText` reads.
 * A blank body drops the key so the card falls back to the empty-note
 * placeholder rather than persisting an empty string. An edited note is the
 * owner's words, whoever wrote it first, so its source becomes "user".
 */
export function withText(
  config: Record<string, unknown>,
  text: string
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...config, source: "user" };
  if (text.trim()) out.text = text;
  else delete out.text;
  return out;
}

/**
 * The chart ids a widget shows. `config.chartIds` when present — the explicit
 * subset a user assembled chart-by-chart from the Analyses pane, ordered by the
 * insight's own chart order. Absent means "all charts", i.e. a widget added
 * whole (chat toggle or agent), so older configs keep rendering every chart.
 */
export function shownChartIds(
  config: Record<string, unknown>,
  allChartIds: string[]
): string[] {
  const ids = config.chartIds;
  if (!Array.isArray(ids)) return allChartIds;
  const wanted = new Set(
    ids.filter((id): id is string => typeof id === "string")
  );
  return allChartIds.filter((id) => wanted.has(id));
}

/** Whether a specific chart of the insight is currently shown by the widget. */
export function isChartShown(
  config: Record<string, unknown>,
  chartId: string,
  allChartIds: string[]
): boolean {
  return shownChartIds(config, allChartIds).includes(chartId);
}

/**
 * The full config to PATCH to add a chart to the shown set (config is replaced
 * whole). Idempotent. Once every chart is shown the `chartIds` key is dropped so
 * the widget reverts to the tidy "all charts" form.
 */
export function withChartShown(
  config: Record<string, unknown>,
  chartId: string,
  allChartIds: string[]
): Record<string, unknown> {
  const shown = new Set(shownChartIds(config, allChartIds));
  shown.add(chartId);
  const next = allChartIds.filter((id) => shown.has(id));
  const out = { ...config };
  if (next.length >= allChartIds.length) delete out.chartIds;
  else out.chartIds = next;
  return out;
}

/**
 * The full config to PATCH to hide a chart (config is replaced whole). Hiding
 * the last shown chart keeps an explicit empty subset (`chartIds: []`) — the
 * widget survives so its summary can still render and the Customize menu can
 * re-show charts; absent `chartIds` still means "all charts".
 */
export function withChartHidden(
  config: Record<string, unknown>,
  chartId: string,
  allChartIds: string[]
): Record<string, unknown> {
  const next = shownChartIds(config, allChartIds).filter(
    (id) => id !== chartId
  );
  return { ...config, chartIds: next };
}

/**
 * Whether the widget shows its insight narrative. Hidden only by an explicit
 * `summaryHidden: true`, so older configs keep showing the summary.
 */
export function isSummaryShown(config: Record<string, unknown>): boolean {
  return config.summaryHidden !== true;
}

/**
 * The full config to PATCH for a summary visibility change (config is
 * replaced whole). The key is dropped when shown to keep configs tidy.
 */
export function withSummaryShown(
  config: Record<string, unknown>,
  shown: boolean
): Record<string, unknown> {
  const out = { ...config };
  if (shown) delete out.summaryHidden;
  else out.summaryHidden = true;
  return out;
}

/**
 * Whether a widget's config holds anything the owner arranged by hand — the
 * per-chart spans and renames, the shown-chart subset, the summary toggle and
 * the title override written by the `with*` helpers above.
 *
 * Deleting a widget discards all of it with no undo (the config lives only on
 * the widget), so removal paths that would otherwise be a single click ask for
 * confirmation when this is true. A widget added whole and left alone has an
 * empty config, and stays a one-click remove.
 */
export function hasWidgetCustomization(
  config: Record<string, unknown>
): boolean {
  if (config.summaryHidden === true) return true;
  // An explicit `chartIds` is a customisation at any length: absent means "all
  // charts", so even the empty array is a deliberate "hide everything".
  if (Array.isArray(config.chartIds)) return true;
  // `sizes` is the per-chart span written while an insight's charts each had
  // their own grid card. Nothing writes it now, but a config that carries one
  // was still arranged by hand.
  return ["sizes", "titles", "title", "size"].some((key) => {
    const value = config[key];
    if (typeof value === "string") return value.trim().length > 0;
    if (value && typeof value === "object")
      return Object.keys(value).length > 0;
    return false;
  });
}

/**
 * The insight module's display title: the widget's `config.title` override,
 * else the shared `firstChartTitle` fallback over all charts (not just shown
 * ones, so the title doesn't jump when charts are hidden), else "Analysis".
 *
 * The Analyses panel resolves a curated insight's own `record.title` ahead of
 * that fallback; there is deliberately no equivalent here, because the
 * dashboards API's insight expansion carries no title field. Add one here only
 * once it does — mirroring the panel's rule against a title we don't have would
 * just reintroduce the divergence the shared fallback removes.
 */
export function moduleTitle(widget: DashboardWidget): string {
  const override =
    typeof widget.config.title === "string" ? widget.config.title.trim() : "";
  if (override) return override;
  return firstChartTitle(widget.insight?.charts ?? []) || "Analysis";
}

/**
 * Everything the dashboard's insight module renders, in one node-testable
 * shape: header title, narrative visibility, the shown chart cards
 * (`dashboardWidgetToInsightWidgets`) and the full chart roster for the
 * Customize menu (position order, with per-chart rename overrides applied).
 */
export interface InsightModuleView {
  title: string;
  /** The narrative to render; "" when absent or blank. */
  summaryText: string;
  summaryShown: boolean;
  /**
   * No generation provenance ⇒ curated — the same rule `WidgetMessage`
   * applies to each card, so the module caption never contradicts the cards
   * beneath it.
   */
  curated: boolean;
  /**
   * The insight's one recorded dataset, which the module caption names (a
   * curated insight only). Read from the insight, not the shown cards, so a
   * module showing only its summary still names it.
   */
  dataset?: AnalyzedDataset;
  cards: InsightWidget[];
  allCharts: { id: string; title: string; shown: boolean }[];
  /**
   * Whether the Customize menu has a choice to offer. Its rows toggle the
   * pieces the insight holds — the summary and each chart — so with a single
   * piece the only toggle blanks the card (removing it is the X's job). A
   * piece already hidden keeps the menu, so it can be shown again.
   */
  customizable: boolean;
}

export function insightModule(widget: DashboardWidget): InsightModuleView {
  const charts = [...(widget.insight?.charts ?? [])].sort(
    (a, b) => a.position - b.position
  );
  const shown = new Set(
    shownChartIds(
      widget.config,
      charts.map((c) => c.id)
    )
  );
  const summaryText = widget.insight?.insight_text?.trim()
    ? widget.insight.insight_text
    : "";
  const summaryShown = isSummaryShown(widget.config);
  const pieces = charts.length + (summaryText ? 1 : 0);
  const anyHidden =
    charts.some((c) => !shown.has(c.id)) || (!!summaryText && !summaryShown);
  // Parsed once here for the caption and every card.
  const analysisInputs = toAnalysisInputs(
    widget.insight?.analysis_inputs,
    widget.insight?.id
  );
  return {
    title: moduleTitle(widget),
    summaryText,
    summaryShown,
    curated: isCuratedInsight(widget.insight?.codeact_parts),
    dataset: soleDataset(analysisInputs),
    cards: dashboardWidgetToInsightWidgets(widget, analysisInputs),
    allCharts: charts.map((chart) => ({
      id: chart.id,
      title: chartTitleOverride(widget.config, chart.id) ?? chart.title,
      shown: shown.has(chart.id),
    })),
    customizable: pieces > 1 || anyHidden,
  };
}

/**
 * The dashboard widget already showing the curated analysis of `datasetId`,
 * if any. A curated insight's charts are all computed from one dataset, so a
 * match is an insight widget with no generation provenance whose every chart
 * carries that `dataset_id`. Rows persisted before `dataset_id` existed never
 * match, so this is a best-effort "On dashboard" signal, not a guarantee.
 */
export function findCuratedWidgetForDataset(
  widgets: readonly DashboardWidget[],
  datasetId: number
): DashboardWidget | undefined {
  return widgets.find((widget) => {
    const insight = widget.insight;
    if (widget.widget_type !== "insight" || !insight) return false;
    if (!isCuratedInsight(insight.codeact_parts)) return false;
    return (
      insight.charts.length > 0 &&
      insight.charts.every((chart) => chart.dataset_id === datasetId)
    );
  });
}

/**
 * Integrated alerts in the dataset catalogue (`app/constants/datasets.ts`);
 * the backend's alerts summary keys its "has an integrated alerts chart"
 * rule on the same id.
 */
export const INTEGRATED_ALERTS_DATASET_ID = 11;

/**
 * The first alerts list widget (`widget_type: "alerts"`) as the grid shows
 * them, top-level widgets first and then section by section, for the alerts
 * banner to link to.
 */
export function firstAlertsWidgetId(dashboard: Dashboard): string | undefined {
  for (const { widgets } of widgetContainers(dashboard)) {
    const alerts = widgets.find((widget) => widget.widget_type === "alerts");
    if (alerts) return alerts.id;
  }
  return undefined;
}

/** VIIRS fire alerts in the dataset catalogue, as `INTEGRATED_ALERTS_DATASET_ID`. */
const VIIRS_FIRE_ALERTS_DATASET_ID = 13;

/** Whether a chart or map of the widget shows VIIRS fire alerts. */
function showsViirs({ insight, config }: DashboardWidget): boolean {
  const map = config.dataset as { dataset_id?: unknown } | undefined;
  return (
    map?.dataset_id === VIIRS_FIRE_ALERTS_DATASET_ID ||
    !!insight?.charts.some(
      (chart) => chart.dataset_id === VIIRS_FIRE_ALERTS_DATASET_ID
    )
  );
}

/**
 * Where the alerts banner links for fires: the first fire alerts list on
 * screen, else the first VIIRS chart or map. Undefined when the dashboard
 * shows no fires.
 */
export function firstFiresWidgetId(dashboard: Dashboard): string | undefined {
  const widgets = widgetContainers(dashboard).flatMap((c) => c.widgets);
  const target =
    widgets.find((widget) => widget.widget_type === "fire_alerts") ??
    widgets.find(showsViirs);
  return target?.id;
}

/**
 * Whether the dashboard page shows the widget grid rather than the empty-state
 * hero: whether the grid has anything to render. That is asked of the grid's
 * own grouping, so the two cannot disagree — an owner's empty section counts
 * (the grid keeps it, so "Create new section" on an empty dashboard leaves a
 * section on screen), a viewer's does not. A curated analysis on its way onto
 * the dashboard counts too: its loading module must appear the moment the
 * user toggles the card, even on a dashboard that has no widgets yet.
 */
export function hasDashboardContent(
  dashboard: Dashboard,
  { isOwner, pendingCount }: { isOwner: boolean; pendingCount: number }
): boolean {
  return (
    pendingCount > 0 ||
    widgetContainers(dashboard, { keepEmptySections: isOwner }).length > 0
  );
}

/**
 * The pending entries the grid should still render as loading modules: those
 * not yet superseded by a real widget. A completed run is matched by its
 * persisted insight id once the entry carries one, else by the curated widget
 * for its dataset. Covers the moment between the dashboard refetch landing
 * and the owner of the entry clearing it, so the grid never shows a module
 * twice.
 */
export function unresolvedPendingInsightWidgets(
  pending: readonly PendingInsightWidget[],
  widgets: readonly DashboardWidget[]
): PendingInsightWidget[] {
  return pending.filter((entry) => {
    if (
      entry.insightId &&
      widgets.some((w) => w.insight_id === entry.insightId)
    ) {
      return false;
    }
    return !findCuratedWidgetForDataset(widgets, entry.datasetId);
  });
}

/**
 * Maps a dashboard insight widget (snake_case REST shape) to the
 * `InsightWidget`s consumed by `WidgetMessage` — the persisted counterpart
 * of `generateInsightsTool`, which produces one card per chart. Only the
 * widget's shown charts (`config.chartIds`, or all when absent) are returned.
 * Returns `[]` when there is nothing to render (insight hidden from this
 * viewer, or no shown charts); the caller shows a "not available" placeholder
 * per the API contract.
 *
 * The widget's `config.title` override and the insight narrative apply to
 * the first chart (the card's visual header); provenance parts feed the
 * "view how this was generated" drawer. Every card carries the insight's own
 * recorded inputs, never the dashboard's area: an insight added from another
 * area must say so.
 *
 * The chart's registry colours go through `pickChartColors`, as on the chat
 * and Analyses paths, so a chart looks the same on all three.
 *
 * `insightModule` passes the inputs it already parsed, so they are parsed once.
 */
export function dashboardWidgetToInsightWidgets(
  widget: DashboardWidget,
  analysisInputs: AnalysisInputs = toAnalysisInputs(
    widget.insight?.analysis_inputs,
    widget.insight?.id
  )
): InsightWidget[] {
  const insight = widget.insight;
  if (!insight?.charts?.length) return [];

  const codeactParts = codeActParts(insight.codeact_parts);
  const generation = codeactParts.length
    ? { codeact_parts: codeactParts }
    : undefined;
  const titleOverride =
    typeof widget.config.title === "string" ? widget.config.title : undefined;

  const sorted = [...insight.charts].sort((a, b) => a.position - b.position);
  const shown = new Set(
    shownChartIds(
      widget.config,
      sorted.map((c) => c.id)
    )
  );

  return sorted
    .filter((chart) => shown.has(chart.id))
    .map((chart, index) => {
      // Long-format line/area rows become one series per category here, so
      // the chart widget only ever sees wide rows.
      const pivoted = pivotByColorField({
        type: chart.chart_type,
        data: chart.chart_data,
        xAxis: chart.x_axis,
        yAxis: chart.y_axis,
        colorField: chart.color_field,
      });
      const seriesFields =
        pivoted?.seriesFields ?? chart.series_fields ?? undefined;
      return {
        id: chart.id,
        type: CHART_TYPES.has(chart.chart_type)
          ? (chart.chart_type as InsightWidget["type"])
          : "table",
        // Per-chart rename wins; else the legacy first-chart `config.title`
        // override; else the chart's own title.
        title:
          chartTitleOverride(widget.config, chart.id) ??
          ((index === 0 && titleOverride) || chart.title),
        description: index === 0 ? (insight.insight_text ?? "") : "",
        data: pivoted?.data ?? chart.chart_data,
        xAxis: chart.x_axis,
        yAxis: chart.y_axis,
        ...(seriesFields?.length ? { seriesFields } : {}),
        ...pickChartColors({
          colorMap: chart.color_map,
          seriesColor: chart.series_color,
          divergentColors: chart.divergent_colors,
        }),
        ...(generation ? { generation } : {}),
        analysisInputs,
      };
    });
}

/**
 * A text widget's markdown body (`config.text` per the widgets API), or null
 * when absent/blank — the caller shows a placeholder. The API validates the
 * key on create, so null means a malformed or hand-written config.
 */
export function widgetText(config: Record<string, unknown>): string | null {
  return typeof config.text === "string" && config.text.trim()
    ? config.text
    : null;
}

/** Who wrote a note: an analysis template's fixed copy, the owner, or AI. */
export type NoteSource = "template" | "user" | "ai";

/**
 * A text widget's `config.source` per the widgets API. The agent writes none,
 * and notes from before the key existed have none, so absent (or unknown)
 * reads as "ai", the caption every note carried before.
 */
export function noteSource(config: Record<string, unknown>): NoteSource {
  return config.source === "template" || config.source === "user"
    ? config.source
    : "ai";
}
