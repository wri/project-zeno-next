import {
  createElement,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Chart, useChart } from "@chakra-ui/charts";
import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  ComposedChart,
  CartesianGrid,
  Label,
  Legend,
  ReferenceDot,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  usePlotArea,
  type LegendPayload,
} from "recharts";
import formatChartData, {
  axisUnit,
  formatYAxisLabel,
  formatXAxisLabel,
  formatTooltipValue,
  toAxisLabel,
} from "@/app/utils/formatCharts";
import {
  curatedColumnLabel,
  insightTitle,
  isColumnKey,
  isCuratedWidget,
  type InsightWidget,
} from "@/src/entities/insight";
import { STROKE_DASH_PATTERNS } from "@/app/utils/ChartColors";
import usePrefersReducedMotion from "@/src/shared/lib/hooks/use-prefers-reduced-motion";
import {
  dayTitle,
  fillMissingDays,
  isDailyAxis,
  labelChars,
  pickDailyTicks,
} from "@/src/shared/lib/date-axis/date-axis";
import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";
import { formatNumber } from "@/src/shared/lib/number-format";
import { isYearColumn } from "@/src/shared/lib/year-column";

type ChartType =
  | "bar"
  | "stacked-bar"
  | "grouped-bar"
  | "line"
  | "area"
  | "pie"
  | "scatter"
  | "stacked-bar-with-line";

const TICK_FONT_PX = 11;
const CHAR_PX = 6.5; // empirical sans-serif glyph width at 11px
const TICK_MARGIN = 6; // gap between tick text and axis line
const TITLE_BAND = 22; // reserved column: title (~14px) + breathing room
const TICK_ANGLE_RAD = (35 * Math.PI) / 180;
const MAX_X_TICKS = 12; // density target before we thin tick labels
const ANIMATION_MS = 650; // entry animation; disabled under reduced motion
const MAX_LINE_DOTS = 14; // beyond this, per-point dots become noise
// Assumed chart width until the first measurement lands: a single-column
// dashboard card, so the first paint of a daily axis is already sensible.
const DEFAULT_CHART_WIDTH_PX = 560;
// Room kept right of the plot for the last tick's overhang (the axis pads by
// half the widest label) so the fit test does not overcount.
const DAILY_AXIS_RIGHT_RESERVE_PX = 30;
// The total above a daily stacked bar's tallest day ("89 ha"): bold, a step
// up from the ticks, the y-axis stretched by PEAK_HEADROOM so it fits below
// the legend.
const PEAK_FONT_PX = 12;
const PEAK_CHAR_PX = 7.5; // bold glyph width at 12px
const PEAK_GAP_PX = 6; // between the bar's top and the label's baseline
const PEAK_HEADROOM = 1.1;

/**
 * The element's content width, tracked across resizes. Null until measured,
 * and in environments without ResizeObserver.
 */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width))
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
// A donut can't use extra horizontal room (fixed radius, side legend), so in
// a full-width dashboard card its content caps at the single-column content
// width (~592px column minus card/shell padding) and centers. Without the cap
// the pie sits far left and the 42%-wide legend pins to the far right edge.
const PIE_FULL_WIDTH_MAX = "540px";

// Chart wrapper components
type ChartWrapperComponent =
  | typeof BarChart
  | typeof AreaChart
  | typeof LineChart
  | typeof PieChart
  | typeof ScatterChart
  | typeof ComposedChart;

const chartWrappers: Record<ChartType, ChartWrapperComponent> = {
  bar: BarChart,
  "stacked-bar": BarChart,
  "grouped-bar": BarChart,
  line: LineChart,
  area: AreaChart,
  pie: PieChart,
  scatter: ScatterChart,
  "stacked-bar-with-line": ComposedChart,
};

/** What a screen reader calls each chart. */
const CHART_KIND: Record<ChartType, MessageKey> = {
  bar: "analysis.chart.kind.bar",
  "stacked-bar": "analysis.chart.kind.stackedBar",
  "grouped-bar": "analysis.chart.kind.groupedBar",
  line: "analysis.chart.kind.line",
  area: "analysis.chart.kind.area",
  pie: "analysis.chart.kind.pie",
  scatter: "analysis.chart.kind.scatter",
  "stacked-bar-with-line": "analysis.chart.kind.stackedBarWithLine",
};

interface ChartWidgetProps {
  widget: InsightWidget;
  expanded?: boolean;
  /**
   * Rescale the y-axis to the data range instead of anchoring at zero.
   * Useful for flat series; offered only for line/area/scatter — truncated
   * axes misrepresent bar charts, whose lengths encode magnitude.
   */
  fitYAxis?: boolean;
  /**
   * The host card spans both dashboard columns. Cartesian charts stretch to
   * fill that room naturally; a pie instead caps its chart+legend block at
   * the single-column width and centers it, so full width reads as a
   * deliberate layout rather than a small chart with stranded legend.
   */
  fullWidth?: boolean;
  /**
   * Render the built-in legend. Set false when the host supplies its own
   * (the net-flux card groups its series into Emissions/Removals columns,
   * which the generic legend can't express).
   */
  showLegend?: boolean;
  /**
   * Pin the y-axis to specific round-number ticks and the domain that holds
   * them, instead of letting recharts pick. The curated net-flux card does
   * this so its axis reads `1500 1000 500 0 -500` exactly as the design draws
   * it. Both must be supplied together — ticks outside the domain don't render.
   */
  yTicks?: number[];
  yDomain?: [number, number];
  /**
   * Format y-axis tick labels. Defaults to the shared `formatYAxisLabel`, which
   * compacts at ≥1000 ("1.5K"); the net-flux card overrides it to print plain
   * integers. Also drives the tick-width measurement, so the axis gutter is
   * sized for the strings actually rendered.
   */
  yTickFormatter?: (value: number) => string;
  /**
   * Format x-axis tick labels. Defaults to the shared `formatXAxisLabel`; the
   * net-flux card overrides it to abbreviate years ("'17") once its container
   * gets too narrow for four digits per tick.
   */
  xTickFormatter?: (value: string | number, key?: string) => string;
  /**
   * Y-axis title, rendered verbatim in place of the default `toAxisLabel(yAxis)`.
   * For a chart whose `yAxis` key is empty (the curated LGMS charts): setting
   * the key instead would also re-route tick and tooltip formatting through it.
   * The net-flux card passes "Net flux (Mt CO₂e/yr)" so the unit reads off the
   * axis rather than the stat header.
   */
  yAxisLabel?: string;
  /**
   * Override the tooltip's content renderer entirely. Escape hatch for a
   * chart whose series count makes the default per-series `Chart.Tooltip`
   * list (one line per series) taller than the plot itself — the net-flux
   * card's Full-detail view is 12 series tall. Takes recharts' own
   * tooltip props, not `ChartWidgetProps`, plus `seriesOrder`: the series
   * names in declaration (stacking) order, because recharts' `payload` order
   * is its registration order and can differ.
   */
  tooltipContent?: (props: {
    active?: boolean;
    payload?: Array<{
      dataKey?: string | number;
      name?: string | number;
      value?: number;
      color?: string;
    }>;
    label?: string | number;
    seriesOrder: string[];
  }) => React.ReactNode;
}

/**
 * Y-axis gutter width: tick text plus its margin, plus a title band ONLY when
 * a y-axis title will actually render (`{yAxisTitle && <Label .../>}` below) —
 * an empty `yAxis` with no `yAxisLabel` got 22px of unused whitespace reserved
 * for a title that never draws, crowding the plot and its x-axis ticks.
 * Exported for a regression test; not meant as a general utility.
 */
export function computeYAxisWidth(
  longestYTickChars: number,
  hasYAxisTitle: boolean
): number {
  return Math.ceil(
    longestYTickChars * CHAR_PX + TICK_MARGIN + (hasYAxisTitle ? TITLE_BAND : 0)
  );
}

/**
 * Chart types that read as a timeline when their x-axis is day by day:
 * integrated alerts as a line (older insights) or as daily stacked bars.
 */
const DAILY_AXIS_TYPES: ReadonlySet<string> = new Set([
  "line",
  "area",
  "stacked-bar",
]);

/**
 * The rows of a day-by-day chart with a slot for every day between the
 * first and the last, the days the data omits as empty rows (a gap, not a
 * zero), or null when the chart has no daily axis.
 */
export function dailyAxisRows<T extends Record<string, unknown>>(
  type: string,
  rows: T[],
  xAxis: string
): T[] | null {
  if (!DAILY_AXIS_TYPES.has(type) || !isDailyAxis(rows, xAxis)) return null;
  return fillMissingDays(rows, xAxis);
}

/**
 * The legend's order: a stacked bar's series bottom up, as they stack (the
 * first series is the bottom of the stack), so the first swatch is the
 * segment on the axis; recharts' alphabetical order otherwise.
 */
export function legendItemSorter(
  type: string,
  seriesOrder: string[]
): "value" | ((item: Pick<LegendPayload, "dataKey">) => number) {
  if (type !== "stacked-bar") return "value";
  return (item) => seriesOrder.indexOf(String(item.dataKey));
}

/**
 * The x of the tallest stacked bar and its total, for the label above it;
 * null when no bar has any. The first of equal bars wins.
 */
export function stackPeak(
  rows: Record<string, unknown>[],
  xAxis: string,
  seriesKeys: string[]
): { x: string | number; total: number } | null {
  let peak: { x: string | number; total: number } | null = null;
  for (const row of rows) {
    let total = 0;
    for (const key of seriesKeys) {
      const value = Number(row[key]);
      if (Number.isFinite(value)) total += value;
    }
    if (total > 0 && (!peak || total > peak.total)) {
      peak = { x: row[xAxis] as string | number, total };
    }
  }
  return peak;
}

/**
 * A bar's total as its label reads: "89 ha". Whole units, but one decimal
 * under 10, so a quiet week's 0.4 ha does not read as 0.
 */
export function formatStackTotal(total: number, yAxis: string): string {
  const value = formatNumber(total, {
    maximumFractionDigits: total < 10 ? 1 : 0,
  });
  const unit = axisUnit(yAxis);
  return unit ? `${value} ${unit}` : value;
}

/** Chart types where a fit-to-data y-axis is honest and useful. */
export const AXIS_FIT_TYPES: ReadonlySet<string> = new Set([
  "line",
  "area",
  "scatter",
]);

/**
 * Floor the y-domain to a round number just below the data minimum, so a
 * fitted axis starts at e.g. 35,000 rather than 35,612. Explicit numbers are
 * needed because recharts' "auto" minimum stays pinned to the 0 baseline
 * that Area items feed into the domain.
 */
function niceFloor(min: number, max: number): number {
  if (!Number.isFinite(min) || min <= 0) return min;
  const range = max - min || Math.abs(min) || 1;
  const step = Math.pow(10, Math.floor(Math.log10(range)));
  return Math.floor(min / step) * step;
}

/**
 * A column's name on screen: the app's own for a curated chart, else the key
 * made readable, as the AI wrote it.
 */
const columnLabel = (
  key: string,
  curated: boolean,
  t: (message: MessageKey) => string
): string => (curated && curatedColumnLabel(key, t)) || toAxisLabel(key);

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value: number;
    name: string;
    payload: { [key: string]: string | number };
  }>;
}

const CustomScatterTooltip = ({
  active,
  payload,
  curated,
}: CustomTooltipProps & { curated: boolean }) => {
  const { t } = useTranslation();
  if (active && payload && payload.length >= 2) {
    const dataPoint = payload[0].payload;
    const axisPayloads = [payload[0], payload[1]];

    return (
      <Box
        bg="bg.panel"
        p={2}
        py={1}
        borderRadius="md"
        boxShadow="md"
        border="1px"
        borderColor="border"
      >
        {dataPoint.name && (
          <Heading size="xs" mb={1}>
            {String(dataPoint.name)}
          </Heading>
        )}
        {axisPayloads.map((axisPayload, idx) => (
          <Flex
            key={idx}
            justifyContent="space-between"
            fontSize="xs"
            fontWeight="normal"
            color="fg.muted"
          >
            <Text as="span" mr={4}>
              {columnLabel(axisPayload.name, curated, t)}
            </Text>
            <Text fontFamily="mono" textAlign="right">
              {formatTooltipValue(axisPayload.value, axisPayload.name)}
            </Text>
          </Flex>
        ))}
      </Box>
    );
  }

  return null;
};

interface CustomPieLegendProps {
  series: { name?: string | number; color?: string }[];
  /** Share of total per slice name, formatted (e.g. "26%"). */
  shares?: Map<string, string>;
}

const CustomPieLegend = ({ series, shares }: CustomPieLegendProps) => {
  if (!series) return null;

  return (
    <Flex direction="column" gap={1} as="ul" listStyleType="none" m={0} p={0}>
      {series
        .filter((entry) => entry.name && entry.color)
        .map((entry, index) => {
          const share = shares?.get(String(entry.name));
          return (
            <Flex as="li" key={`item-${index}`} align="center" gap={1.5}>
              <Box
                w={2.5}
                h={2.5}
                bg={entry.color}
                border="1px solid"
                borderColor="neutral.400"
                rounded="sm"
                flexShrink={0}
              />
              <Text
                fontSize="2xs"
                color="neutral.500"
                overflow="hidden"
                textOverflow="ellipsis"
                whiteSpace="nowrap"
                flex="1"
              >
                {String(entry.name)}
              </Text>
              {share && (
                <Text
                  fontSize="2xs"
                  color="fg.muted"
                  fontFamily="mono"
                  flexShrink={0}
                  css={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {share}
                </Text>
              )}
            </Flex>
          );
        })}
    </Flex>
  );
};

/** "26%" for most slices, "<1%" for slivers — keeps the legend scannable. */
function formatShare(value: number, total: number): string | undefined {
  if (!total || total <= 0 || !Number.isFinite(value)) return undefined;
  const share = value / total;
  const percent = (n: number) => formatNumber(n, { style: "percent" });
  return share > 0 && share < 0.01 ? `<${percent(0.01)}` : percent(share);
}

/**
 * The label of the ReferenceDot on the tallest bar's top: its total, centred
 * on the bar but kept inside the plot, so a peak on the first or last day is
 * not clipped.
 */
function StackPeakLabel({
  viewBox,
  text,
}: {
  viewBox?: { x?: number; y?: number };
  text: string;
}) {
  const plotArea = usePlotArea();
  if (!plotArea || viewBox?.x == null || viewBox?.y == null) return null;
  const half = (labelChars(text) * PEAK_CHAR_PX) / 2;
  const x = Math.min(
    Math.max(viewBox.x, plotArea.x + half),
    plotArea.x + plotArea.width - half
  );
  return (
    <text
      x={x}
      y={viewBox.y - PEAK_GAP_PX}
      textAnchor="middle"
      // Inline, not presentation attributes: those lose to Chakra's reset
      // (see the tick font-size note below).
      style={{
        fontSize: `${PEAK_FONT_PX}px`,
        fontWeight: 600,
        fill: "var(--chakra-colors-fg)",
      }}
    >
      {text}
    </text>
  );
}

/**
 * Donut centre total. Rendered as a <Pie> child so it sits in the chart's
 * SVG; reads the plot area from recharts context because the pie (default
 * cx/cy of 50%) is centred there. Recharts 3 doesn't hand <Label content>
 * renderers a viewBox, so a context-reading component is the reliable path.
 */
function DonutCenterLabel({
  total,
  axisKey,
  expanded = false,
}: {
  total: number;
  axisKey?: string;
  expanded?: boolean;
}) {
  const plotArea = usePlotArea();
  if (!plotArea || total <= 0) return null;
  const cx = plotArea.x + plotArea.width / 2;
  const cy = plotArea.y + plotArea.height / 2;
  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
      <tspan
        x={cx}
        fontSize={expanded ? "22" : "14"}
        fontWeight="600"
        fill="var(--chakra-colors-fg)"
      >
        {formatYAxisLabel(total, axisKey)}
      </tspan>
    </text>
  );
}

interface CustomPieTooltipWithTotalProps extends CustomTooltipProps {
  total?: number;
}

const CustomPieTooltip = ({
  active,
  payload,
  total,
}: CustomPieTooltipWithTotalProps) => {
  if (active && payload && payload.length) {
    const dataPoint = payload[0];
    const value = Number(dataPoint.value);
    const pct =
      total && total > 0
        ? formatNumber(value / total, {
            style: "percent",
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })
        : null;
    return (
      <Box bg="bg.panel" p={2} py={1} borderRadius="sm" boxShadow="sm">
        <Flex
          fontSize="xs"
          fontWeight="normal"
          alignItems="center"
          color="fg.muted"
          gap={1}
        >
          <Box
            h={2}
            w={2}
            rounded="full"
            bg={dataPoint.payload.color}
            boxShadow="inset"
          />
          <Text as="span" mr={4}>
            {dataPoint.name}
          </Text>
          <Text fontFamily="mono" textAlign="right">
            {formatTooltipValue(value)}
            {pct !== null && (
              <Text as="span" color="fg.subtle" ml={1}>
                ({pct})
              </Text>
            )}
          </Text>
        </Flex>
      </Box>
    );
  }
  return null;
};

function ChartFallback({ message }: { message: string }) {
  return (
    <Flex
      align="center"
      justify="center"
      minH="120px"
      border="1px dashed"
      borderColor="border"
      borderRadius="md"
      p={4}
    >
      <Text fontSize="sm" color="fg.muted">
        {message}
      </Text>
    </Flex>
  );
}

export default function ChartWidget({
  widget,
  expanded = false,
  fitYAxis = false,
  fullWidth = false,
  showLegend = true,
  yTicks,
  yDomain,
  yTickFormatter,
  xTickFormatter,
  yAxisLabel,
  tooltipContent,
}: ChartWidgetProps) {
  const { t } = useTranslation();
  const curated = isCuratedWidget(widget);
  const {
    data,
    xAxis,
    yAxis,
    type,
    seriesFields,
    lineField,
    datasetName,
    colorMap,
    seriesColor,
    divergentColors,
  } = widget;
  const ChartTypeWrapper = chartWrappers[type as ChartType];

  // Depends on the individual fields rather than `widget`: callers rebuild the
  // widget object on render (see chartsToWidgets), but these values come
  // straight off the fetched chart and keep a stable identity.
  const {
    data: formattedData,
    series,
    dailyAxis,
  } = useMemo(() => {
    if (!xAxis) return { data: [], series: [], dailyAxis: false };
    const formatted = formatChartData(
      data,
      type,
      xAxis,
      yAxis,
      datasetName,
      seriesFields,
      { colorMap, seriesColor, divergentColors },
      lineField
    );
    // A day-by-day chart reads as a timeline only if every day holds a
    // slot, so the days the data omits are filled with empty rows.
    const daily = dailyAxisRows(type, formatted.data, xAxis);
    return daily
      ? { ...formatted, data: daily, dailyAxis: true }
      : { ...formatted, dailyAxis: false };
  }, [
    data,
    type,
    xAxis,
    yAxis,
    datasetName,
    seriesFields,
    lineField,
    colorMap,
    seriesColor,
    divergentColors,
  ]);

  // Humanize series labels that are raw column keys (snake_case or the
  // y-axis key) — tooltip and legend then show "Tree cover loss (ha)"
  // instead of "tree_cover_loss_ha". Category-valued series names like
  // "DR Congo" are left untouched. dataKeys still use the raw `name`.
  const labelledSeries = useMemo(
    () =>
      series.map((s) =>
        s.name === yAxis || isColumnKey(s.name)
          ? { ...s, label: columnLabel(s.name, curated, t) }
          : s
      ),
    [series, yAxis, curated, t]
  );

  const chart = useChart({ data: formattedData, series: labelledSeries });
  const [rootRef, measuredWidth] = useElementWidth<HTMLDivElement>();
  const prefersReducedMotion = usePrefersReducedMotion();
  const animate = !prefersReducedMotion;

  const pieTotal = useMemo(() => {
    if (type !== "pie" || !yAxis) return 0;
    return formattedData.reduce((sum, d) => sum + (Number(d[yAxis]) || 0), 0);
  }, [type, yAxis, formattedData]);

  if (!xAxis || (type === "scatter" && !yAxis)) {
    return <ChartFallback message={t("analysis.chart.missingAxis")} />;
  }

  const pieShares = new Map<string, string>();
  if (type === "pie") {
    for (const row of formattedData) {
      const share = formatShare(Number(row[yAxis]), pieTotal);
      if (share) pieShares.set(String(row[xAxis]), share);
    }
  }

  if (!ChartTypeWrapper || formattedData.length === 0 || series.length === 0) {
    return (
      <ChartFallback
        message={
          !ChartTypeWrapper
            ? t("analysis.chart.unsupported", { type })
            : t("analysis.chart.noData")
        }
      />
    );
  }

  // A daily axis's labels are chosen with its ticks, further down, once the
  // plot width is known.
  let dailyTickLabels: Map<string, string> | undefined;
  const xTickLabel = (value: string | number) =>
    xTickFormatter
      ? xTickFormatter(value, xAxis)
      : dailyAxis
        ? (dailyTickLabels?.get(String(value)) ?? String(value))
        : formatXAxisLabel(value, xAxis);

  // Determine if the x-axis has long categorical labels that need angling
  const isNumericXAxis =
    type === "scatter" ||
    isYearColumn(xAxis) ||
    (formattedData.length > 0 && typeof formattedData[0][xAxis] === "number");
  const needsAngledTicks =
    !dailyAxis &&
    ((!isNumericXAxis && formattedData.length > 4) ||
      (isNumericXAxis && formattedData.length > 10));

  // preserveStartEnd silently drops a mid-axis tick when (N-1) doesn't
  // divide evenly; build explicit ticks so the last data point is labeled.
  let xTicks: (string | number)[] | undefined;
  if (type !== "scatter" && formattedData.length > MAX_X_TICKS) {
    const step = Math.ceil((formattedData.length - 1) / MAX_X_TICKS);
    xTicks = [];
    for (let i = 0; i < formattedData.length; i += step) {
      xTicks.push(formattedData[i][xAxis] as string | number);
    }
    const last = formattedData[formattedData.length - 1][xAxis] as
      | string
      | number;
    if (xTicks[xTicks.length - 1] !== last) xTicks.push(last);
  }

  // Sized from the longest formatted tick so titles hug the ticks regardless
  // of content — fixed sizes leave dead bands or cause overlap. The same pass
  // detects negative values (e.g. GHG net-flux sinks) so the Y domain can
  // extend below zero instead of clipping those bars.
  const yKeys = type === "scatter" ? [yAxis] : series.map((s) => s.name);
  let longestXTickChars = 0;
  let longestYTickChars = 0;
  let hasNegativeValues = false;
  let dataMinValue = Infinity;
  let dataMaxValue = -Infinity;
  // The gutter has to be sized for the strings actually rendered, so the
  // measurement below uses whatever formatter the axis will use.
  const yTickLabel = (value: number) =>
    yTickFormatter
      ? yTickFormatter(value)
      : String(formatYAxisLabel(value, yAxis));
  for (const row of formattedData) {
    const xFormatted =
      type === "scatter"
        ? formatYAxisLabel(Number(row[xAxis]), xAxis)
        : xTickLabel(row[xAxis] as string | number);
    longestXTickChars = Math.max(
      longestXTickChars,
      labelChars(String(xFormatted))
    );

    for (const k of yKeys) {
      const v = Number(row[k]);
      if (!Number.isFinite(v)) continue;
      if (v < 0) hasNegativeValues = true;
      dataMinValue = Math.min(dataMinValue, v);
      dataMaxValue = Math.max(dataMaxValue, v);
      // With pinned ticks the rendered strings are exactly `yTicks`, measured
      // below; data values are a stand-in only for recharts' own tick choice.
      // Measuring them regardless let an unrounded "-559.12" widen the gutter
      // that only ever draws "-500", leaving a gap between title and ticks.
      if (!yTicks) {
        longestYTickChars = Math.max(
          longestYTickChars,
          labelChars(yTickLabel(v))
        );
      }
    }
  }

  // A daily stacked bar labels its tallest day with the day's total, so the
  // period's worst day reads without a hover. Not on a pinned axis: it
  // cannot stretch to make room, and the label would reach the legend.
  const peak =
    type === "stacked-bar" && dailyAxis && !yDomain && !yTicks
      ? stackPeak(formattedData, xAxis, yKeys)
      : null;

  // Pinned ticks can sit outside the data range (the domain is padded out to
  // the next round number), so they get measured too.
  for (const tick of yTicks ?? []) {
    longestYTickChars = Math.max(
      longestYTickChars,
      labelChars(yTickLabel(tick))
    );
  }

  const xAxisHeight = needsAngledTicks
    ? Math.ceil(
        TICK_MARGIN +
          longestXTickChars * CHAR_PX * Math.sin(TICK_ANGLE_RAD) +
          TICK_FONT_PX * Math.cos(TICK_ANGLE_RAD) +
          TITLE_BAND
      )
    : TICK_MARGIN + TICK_FONT_PX + TITLE_BAND;

  const yAxisTitle = yAxisLabel ?? columnLabel(yAxis, curated, t);
  const yAxisWidth = computeYAxisWidth(longestYTickChars, Boolean(yAxisTitle));

  // A daily axis takes as many calendar-aligned ticks as fit the plot's
  // actual width (a narrow card gets months, a wide one weeks), replacing the
  // fixed-count thinning above, whose ISO labels overlap once squeezed.
  if (dailyAxis && !xTickFormatter) {
    const plotWidth =
      (measuredWidth ?? DEFAULT_CHART_WIDTH_PX) -
      yAxisWidth -
      DAILY_AXIS_RIGHT_RESERVE_PX;
    const picked = pickDailyTicks(
      String(formattedData[0][xAxis]),
      String(formattedData[formattedData.length - 1][xAxis]),
      plotWidth,
      CHAR_PX
    );
    xTicks = picked.ticks;
    dailyTickLabels = picked.labels;
    longestXTickChars = Math.max(
      ...[...picked.labels.values()].map(labelChars)
    );
  }

  const animationProps = {
    isAnimationActive: animate,
    animationDuration: ANIMATION_MS,
    animationEasing: "ease-out" as const,
  };

  const renderChartItems = () => {
    switch (type) {
      case "pie": {
        return (
          <Pie
            data={chart.data}
            nameKey={chart.key(xAxis)}
            dataKey={chart.key(yAxis)}
            innerRadius={expanded ? "42%" : 35}
            outerRadius={expanded ? "80%" : 75}
            {...animationProps}
            startAngle={90}
            endAngle={-270}
          >
            {chart.data.map((entry) => (
              <Cell
                key={`cell-${entry[xAxis]}`}
                fill={chart.color(entry.color as string)}
                strokeWidth={1}
                stroke="var(--chakra-colors-bg)"
              />
            ))}
            <DonutCenterLabel
              total={pieTotal}
              axisKey={yAxis}
              expanded={expanded}
            />
          </Pie>
        );
      }
      case "scatter": {
        return chart.series.map((item) => (
          <Scatter
            key={item.name}
            name={item.name?.toString()}
            data={chart.data} // Scatter plots often use the full dataset
            fill={chart.color(item.color)}
            {...animationProps}
          />
        ));
      }
      case "line": {
        // Per-point dots clutter long series; keep them for short ones and
        // always show an emphasized dot on hover.
        const showDots = formattedData.length <= MAX_LINE_DOTS;
        return chart.series.map((item, idx) => (
          <Line
            key={item.name}
            type="monotone"
            name={item.name?.toString()}
            dataKey={chart.key(item.name)}
            stroke={chart.color(item.color)}
            strokeWidth={2}
            strokeDasharray={
              STROKE_DASH_PATTERNS[idx % STROKE_DASH_PATTERNS.length]
            }
            dot={showDots ? { r: 2.5, strokeWidth: 1 } : false}
            // Filled days hold no value; bridge them rather than break the
            // line, or a lone day's alerts would vanish once dots are off.
            connectNulls={dailyAxis}
            activeDot={{
              r: 4.5,
              strokeWidth: 2,
              stroke: "var(--chakra-colors-bg)",
            }}
            {...animationProps}
          />
        ));
      }
      case "area": {
        return chart.series.map((item, idx) => (
          <Area
            key={item.name}
            type="monotone"
            name={item.name?.toString()}
            dataKey={chart.key(item.name)}
            stackId="a"
            fill={chart.color(item.color)}
            fillOpacity={0.2}
            connectNulls={dailyAxis}
            stroke={chart.color(item.color)}
            strokeWidth={2}
            strokeDasharray={
              STROKE_DASH_PATTERNS[idx % STROKE_DASH_PATTERNS.length]
            }
            activeDot={{
              r: 4.5,
              strokeWidth: 2,
              stroke: "var(--chakra-colors-bg)",
            }}
            {...animationProps}
          />
        ));
      }
      case "bar":
      case "grouped-bar":
      case "stacked-bar": {
        // Rounded tops read well on upward bars only — skip for stacked
        // segments and for divergent charts where bars also point down.
        const barRadius: [number, number, number, number] | undefined =
          type !== "stacked-bar" && !hasNegativeValues
            ? [3, 3, 0, 0]
            : undefined;
        return chart.series.map((item) => (
          <Bar
            key={item.name}
            name={item.name?.toString()}
            dataKey={chart.key(item.name)}
            stackId={type === "stacked-bar" ? "a" : undefined}
            fill={chart.color(item.color)}
            radius={barRadius}
            {...animationProps}
          >
            {typeof formattedData[0]?._barColor === "string" &&
              formattedData.map((entry, index) => (
                <Cell key={index} fill={String(entry._barColor)} />
              ))}
          </Bar>
        ));
      }
      case "stacked-bar-with-line": {
        return chart.series.map((item) =>
          item.name === lineField ? (
            <Line
              key={item.name}
              // Straight segments: the line is a per-year total, and a curve
              // through the points reads as smoothing the data never had.
              type="linear"
              name={item.name?.toString()}
              dataKey={chart.key(item.name)}
              stroke={chart.color(item.color)}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 1, fill: chart.color(item.color) }}
              activeDot={{
                r: 4.5,
                strokeWidth: 2,
                stroke: "var(--chakra-colors-bg)",
              }}
              {...animationProps}
            />
          ) : (
            <Bar
              key={item.name}
              name={item.name?.toString()}
              dataKey={chart.key(item.name)}
              stackId="a"
              fill={chart.color(item.color)}
              {...animationProps}
            >
              {typeof formattedData[0]?._barColor === "string" &&
                formattedData.map((entry, index) => (
                  <Cell key={index} fill={String(entry._barColor)} />
                ))}
            </Bar>
          )
        );
      }
      default:
        return null;
    }
  };

  const pointsSummary =
    type === "pie"
      ? t("analysis.chart.slices", { count: formattedData.length })
      : t("analysis.chart.points", { count: formattedData.length });
  const chartLabel = [
    t("analysis.chart.label", {
      kind: t(CHART_KIND[type as ChartType]),
      title: insightTitle(widget),
      summary: pointsSummary,
    }),
    widget.description || "",
  ]
    .join(" ")
    .trim();

  // Fullscreen sizes the pie itself (percentage radii), so the cap only
  // applies to the in-card full-width case.
  const capPieWidth = fullWidth && !expanded && type === "pie";

  return (
    <Box
      ref={rootRef}
      role="img"
      aria-label={chartLabel}
      tabIndex={0}
      borderRadius="sm"
      maxW={capPieWidth ? PIE_FULL_WIDTH_MAX : undefined}
      mx={capPieWidth ? "auto" : undefined}
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "primary.focusRing",
        outlineOffset: "2px",
      }}
      // Recharts' `tick={{ fontSize }}` renders an SVG `font-size`
      // presentation attribute, which loses to Chakra's CSS reset — ticks
      // render at the inherited ~16-12px, not TICK_FONT_PX. That under-sized
      // the CHAR_PX-based width/height measurements below, which `yAxisWidth`
      // used to over-cover thanks to an unrelated 22px title-band margin;
      // removing that margin (see `yAxisWidth`) exposed the mismatch as
      // clipped tick text ("1500" rendering as "500"). Same fix as
      // `GhgFluxTreeChart`: force the real font-size in CSS instead.
      css={{
        "& .recharts-cartesian-axis-tick-value": {
          fontSize: `${TICK_FONT_PX}px`,
        },
      }}
    >
      <Chart.Root
        maxH={expanded ? "75vh" : type === "pie" ? "190px" : "280px"}
        chart={chart}
        overflow="hidden"
      >
        <ChartTypeWrapper
          // Remount when the series set changes. Recharts stacks bars and
          // orders the tooltip payload by registration order, and a series
          // kept across a change (same `Bar` key) keeps its old slot while
          // the new ones register behind it — e.g. the LGMS agriculture bars
          // when the card swaps roll-ups — so the stack would draw out of
          // order.
          key={yKeys.join("|")}
          data={chart.data}
          // Anchor area fills to the data minimum when fitting, so the 0
          // baseline stops forcing the y-domain down to zero.
          {...(type === "area" && fitYAxis
            ? { baseValue: "dataMin" as const }
            : {})}
          // Diverging stacks (emissions up / removals down) need the sign
          // offset: recharts' default accumulates the running total ignoring
          // sign, which draws negative segments back down from the positive
          // total instead of below the zero line.
          {...(type === "stacked-bar-with-line"
            ? { stackOffset: "sign" as const }
            : {})}
        >
          {type !== "pie" && (
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
          )}
          {showLegend && (
            <Legend
              content={
                type === "pie" ? (
                  <CustomPieLegend series={chart.series} shares={pieShares} />
                ) : (
                  <Chart.Legend />
                )
              }
              itemSorter={legendItemSorter(type, yKeys)}
              align={type === "pie" ? "right" : "left"}
              layout={type === "pie" ? "vertical" : "horizontal"}
              verticalAlign={type === "pie" ? "middle" : "top"}
              wrapperStyle={{
                paddingBottom: "0.5rem",
                maxHeight: "100%",
                width: type === "pie" ? "42%" : undefined,
                overflow: "hidden",
              }}
            />
          )}
          {type !== "pie" && (
            <>
              <XAxis
                dataKey={chart.key(xAxis)}
                type={type === "scatter" ? "number" : undefined}
                name={xAxis}
                axisLine={false}
                tickLine={false}
                tickMargin={TICK_MARGIN}
                tick={
                  needsAngledTicks
                    ? { dx: -3, dy: 4, fontSize: TICK_FONT_PX }
                    : { fontSize: TICK_FONT_PX }
                }
                tickFormatter={(value: number) =>
                  type === "scatter"
                    ? String(formatYAxisLabel(value, chart.key(xAxis)))
                    : String(xTickLabel(value))
                }
                domain={type === "scatter" ? ["auto", "auto"] : undefined}
                angle={needsAngledTicks ? -35 : 0}
                textAnchor={needsAngledTicks ? "end" : "middle"}
                height={xAxisHeight}
                ticks={xTicks}
                interval={0}
                padding={
                  isNumericXAxis
                    ? { left: 10, right: needsAngledTicks ? 14 : 18 }
                    : dailyAxis
                      ? // Flat day ticks centre on the last point, so half the
                        // widest label must fit past it or it clips.
                        {
                          left: 0,
                          right: Math.ceil((longestXTickChars * CHAR_PX) / 2),
                        }
                      : undefined
                }
                fontSize={TICK_FONT_PX}
              >
                {xAxis && (
                  <Label
                    value={columnLabel(xAxis, curated, t)}
                    position="insideBottom"
                    offset={2}
                    style={{
                      fontSize: TICK_FONT_PX,
                      fill: "var(--chakra-colors-fg-muted)",
                    }}
                  />
                )}
              </XAxis>
              <YAxis
                dataKey={type === "scatter" ? chart.key(yAxis) : undefined}
                type="number"
                name={yAxis}
                width={yAxisWidth}
                tickMargin={TICK_MARGIN}
                tickFormatter={(value: number) =>
                  yTickFormatter
                    ? yTickFormatter(value)
                    : String(formatYAxisLabel(value, chart.key(yAxis)))
                }
                ticks={yTicks}
                // Every pinned tick is rendered; letting recharts thin them
                // can drop the zero tick the bars are measured against.
                interval={yTicks ? 0 : undefined}
                axisLine={false}
                tickLine={false}
                // Default: floor at 0 for all-positive data, but extend below
                // zero for divergent datasets (e.g. GHG net flux sinks) so
                // negative bars aren't clipped. "Fit y-axis" rescales to the
                // data range for flat line/area/scatter series. A caller-pinned
                // domain wins over both — it's what holds the pinned ticks.
                domain={
                  yDomain ??
                  (fitYAxis &&
                  AXIS_FIT_TYPES.has(type) &&
                  Number.isFinite(dataMinValue)
                    ? [niceFloor(dataMinValue, dataMaxValue), "auto"]
                    : [(dataMin: number) => Math.min(0, dataMin), "auto"])
                }
                // Without this, recharts re-expands a fitted domain to cover
                // the 0 baseline that area fills contribute.
                allowDataOverflow={fitYAxis && AXIS_FIT_TYPES.has(type)}
                fontSize={TICK_FONT_PX}
              >
                {yAxisTitle && (
                  <Label
                    value={yAxisTitle}
                    angle={-90}
                    position="insideLeft"
                    offset={0}
                    style={{
                      fontSize: TICK_FONT_PX,
                      fill: "var(--chakra-colors-fg-muted)",
                      textAnchor: "middle",
                    }}
                  />
                )}
              </YAxis>
              {hasNegativeValues && (
                <ReferenceLine
                  y={0}
                  stroke="var(--chakra-colors-neutral-400)"
                  strokeWidth={1}
                />
              )}
            </>
          )}
          <Tooltip
            cursor={{ fill: "var(--chakra-colors-black-alpha-200)" }}
            animationDuration={100}
            wrapperStyle={{ zIndex: 9000 }}
            content={
              type === "scatter" ? (
                <CustomScatterTooltip curated={curated} />
              ) : type === "pie" ? (
                <CustomPieTooltip total={pieTotal} />
              ) : tooltipContent ? (
                createElement(tooltipContent, { seriesOrder: yKeys })
              ) : (
                <Chart.Tooltip
                  labelFormatter={
                    dailyAxis ? (day) => dayTitle(String(day)) : undefined
                  }
                  formatter={(value) =>
                    formatTooltipValue(value, chart.key(yAxis))
                  }
                />
              )
            }
          />
          {renderChartItems()}
          {peak && (
            // Room above the tallest bar for its label: the axis stretches
            // to a point just above it and still rounds to recharts' ticks.
            <ReferenceDot
              x={peak.x}
              y={peak.total * PEAK_HEADROOM}
              r={0}
              ifOverflow="extendDomain"
            />
          )}
          {peak && (
            <ReferenceDot
              x={peak.x}
              y={peak.total}
              r={0}
              label={
                <StackPeakLabel text={formatStackTotal(peak.total, yAxis)} />
              }
            />
          )}
        </ChartTypeWrapper>
      </Chart.Root>
    </Box>
  );
}
