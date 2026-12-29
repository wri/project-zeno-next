import type { ParamChipValue } from "@/src/shared/ui/ParamChip";
import type { DatasetDetails } from "./dataset";

/** What a dataset's row and info modal show: its details and its card image. */
export interface DatasetCardInfo {
  dataset: DatasetDetails;
  /** The row's thumbnail (the dataset glyph when omitted) and the modal's picture. */
  img?: string;
}

/**
 * A single read-only parameter chip shown beneath a layer title.
 * e.g. { label: "YEAR", value: "2025" } or { label: "CANOPY", value: "> 30%" }
 */
export type LegendParam = ParamChipValue;

/**
 * What a legend row's info button opens: the details and image of the dataset
 * card the row comes from (or of a boundary layer), with an optional "On this
 * map" note (how the map uses it, e.g. the filter a "within" row applies).
 */
export type LegendInfo = DatasetCardInfo & { note?: string };

/** The context layer the data sits within, e.g. "Primary Forests (2001)". */
export interface ContextLegend {
  title: string;
  color: string;
  info?: LegendInfo;
}
