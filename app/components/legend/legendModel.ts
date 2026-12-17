import type { ContextLegend, LegendParam } from "@/app/components/legend/types";
import {
  CONTEXT_LAYER_METADATA,
  DATASET_CARD_BY_ID,
} from "@/app/constants/datasets";
import { datasetCardInfo } from "@/app/utils/datasetCardInfo";
import { formatCanopyThreshold } from "@/src/shared/lib/format-canopy-threshold/format-canopy-threshold";
import {
  buildDatesParam,
  buildYearParam,
  formatDateRange,
} from "@/src/shared/lib/format-year-range/format-year-range";
import type {
  DatasetCardConfig,
  DatasetLegendConfig,
  LegendLabel,
} from "@/app/constants/datasets";
import { i18n, type MessageKey } from "@/src/shared/lib/i18n";

export interface LegendClass {
  label: string;
  color: string;
}

/**
 * A dataset legend's symbology, parsed once. `symbol` and `categorical` both
 * list classes but the explorer draws them differently, so they stay apart.
 */
export type LegendSymbology =
  | { kind: "symbol" | "categorical"; classes: LegendClass[]; unit: string }
  | {
      kind: "sequential" | "divergent";
      colors: string[];
      minLabel: string;
      maxLabel: string;
      unit: string;
    };

/** A class label in the language on show; "" for a stop with no label. */
function labelText(label: LegendLabel | undefined): string {
  if (label === undefined) return "";
  return typeof label === "string" ? i18n.t(label) : label.text;
}

/**
 * Reads a legend config's symbology, with class labels in the language on
 * show. `unit` is "" when the dataset has none; units are symbols, so they
 * read the same in every language.
 */
export function legendSymbology(legend: DatasetLegendConfig): LegendSymbology {
  const { type, items = [], color } = legend;
  const unit = legend.unit ?? "";

  if (type === "sequential" || type === "divergent") {
    return {
      kind: type,
      colors: items.length > 0 ? items.map((i) => i.color) : [color],
      minLabel: labelText(items[0]?.label),
      maxLabel: labelText(items[items.length - 1]?.label),
      unit,
    };
  }
  return {
    kind: type,
    classes: items.map((i) => ({ label: labelText(i.label), color: i.color })),
    unit,
  };
}

/**
 * A context layer's legend entry: its title, a swatch colour (the first
 * item's, else the legend's own), and the dataset card it comes from, with
 * the legend's info text as the note. Unknown names fall back to the name, a
 * grey swatch and no info.
 */
export function contextLegendFor(name: string): ContextLegend {
  const metadata = CONTEXT_LAYER_METADATA[name];
  const legend = metadata?.legend;
  const card = metadata && DATASET_CARD_BY_ID[metadata.dataset_id];
  return {
    title: legend?.title ?? name,
    color: legend?.items?.[0]?.color ?? legend?.color ?? "#888",
    info: card ? { ...datasetCardInfo(card), note: legend?.info } : undefined,
  };
}

// Maps internal parameter keys to the badge label shown in the legend. A key
// with no label shows upper-cased as it is.
const PARAMETER_LABELS: Record<string, MessageKey> = {
  canopy_cover: "paramChip.canopy",
};

// Maps internal parameter keys to a formatting function that produces the value
// string. Shares the canopy formatter with the insights CANOPY chip.
const PARAMETER_FORMATTERS: Record<string, (v: unknown) => string> = {
  canopy_cover: (v) => formatCanopyThreshold(v as number),
};

/** A complete date range, as ISO dates. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

interface DatedLayer {
  startDate?: string;
  endDate?: string;
}

/** Read a layer's own date range, if it has both bounds. */
function layerDateRange(layer: DatedLayer): DateRange | undefined {
  const { startDate, endDate } = layer;
  return startDate && endDate ? { startDate, endDate } : undefined;
}

/**
 * The URL of the date range a card's tiles draw when given none, for a layer
 * that has no complete date range of its own; undefined otherwise.
 */
export function defaultDateRangeUrlFor(
  card: Pick<DatasetCardConfig, "defaultDateRangeUrl">,
  layer: DatedLayer
): string | undefined {
  return layerDateRange(layer) ? undefined : card.defaultDateRangeUrl;
}

/**
 * The date chip for a dataset layer: YEAR(S) by default, or DATES with full
 * dates for a card whose `legendPeriod` is "days". Undefined when there is no
 * complete date range.
 */
function buildPeriodParam(
  card: Pick<DatasetCardConfig, "legendPeriod">,
  range: DateRange | undefined
): LegendParam | undefined {
  if (card.legendPeriod !== "days") {
    return buildYearParam(range?.startDate, range?.endDate);
  }
  const value = range && formatDateRange(range.startDate, range.endDate);
  return value ? buildDatesParam(value) : undefined;
}

/**
 * Converts a layer's raw parameters object into structured LegendParam chips.
 * Each entry becomes a { label, value } pair rendered as a badge in the card.
 * The date chip comes first, from the layer's date range per the card, else
 * from the date range its tiles draw when given none.
 * Shared by the explorer legend and `mapLegendFor`, the dashboard map legend,
 * which reads widget layers instead of mapStore layers.
 */
export function buildParams(
  card: Pick<DatasetCardConfig, "legendPeriod">,
  layer: DatedLayer & { parameters?: Record<string, unknown> },
  defaultDateRange: DateRange | undefined
): LegendParam[] {
  const result: LegendParam[] = [];
  const periodParam = buildPeriodParam(
    card,
    layerDateRange(layer) ?? defaultDateRange
  );

  if (periodParam) {
    result.push(periodParam);
  }

  for (const [k, v] of Object.entries(layer.parameters ?? {})) {
    if (v === null || v === undefined || v === "") continue;
    const labelKey = PARAMETER_LABELS[k];
    const label = labelKey ? i18n.t(labelKey) : k.toUpperCase();
    const format = PARAMETER_FORMATTERS[k];
    result.push({ label, value: format ? format(v) : String(v) });
  }

  return result;
}
