import { ReactNode } from "react";
import type { ImageryMetadata } from "@/app/constants/planet-metadata";
import type {
  CaptureStatus,
  Scene,
  Sentinel2Request,
} from "@/src/features/imagery";
import type { DatasetCardInfo } from "@/app/utils/datasetCardInfo";
import type { ParamChipValue } from "@/src/shared/ui/ParamChip";

/**
 * A single read-only parameter chip shown beneath a layer title.
 * e.g. { label: "YEAR", value: "2025" } or { label: "CANOPY", value: "> 30%" }
 */
export type LegendParam = ParamChipValue;

/**
 * What a legend row's info button opens: the full metadata of the dataset
 * card the row comes from, with an optional "On this map" note (how the map
 * uses it, e.g. the filter a "within" row applies), or, for a row with no
 * card (a concession boundary), a text popover.
 */
export type LegendInfo =
  | { kind: "dataset"; card: DatasetCardInfo; note?: string }
  | { kind: "text"; text: string };

/** The context layer the data sits within, e.g. "Primary Forests (2001)". */
export interface ContextLegend {
  title: string;
  color: string;
  info?: LegendInfo;
}

/**
 * A contextual sub-layer shown indented under a parent layer card with a
 * "within" prefix. e.g. "within ■ Primary Forests (2001)".
 */
export interface LegendContextLayer extends ContextLegend {
  id: string;
  opacity: number;
  /**
   * Symbol list for context layers whose legend has more than one class.
   * Single-class layers (e.g. Primary Forests) are fully described by the
   * swatch beside the title, so they leave this unset; multi-class ones
   * (Intact Forest Landscapes, with its reduction epochs) would otherwise
   * render with no legend for every class but the first.
   */
  symbology?: ReactNode;
}

/**
 * Represents a single layer in the legend.
 */
export interface LegendLayer {
  id: string;
  title: string;
  opacity: number;
  params?: LegendParam[];
  contextLayer?: LegendContextLayer;
  symbology: ReactNode;
  children?: ReactNode;
  info?: LegendInfo;
  hideOpacityControl?: boolean;
}

/**
 * One Sentinel-2 mosaic in the imagery legend group — a single show_imagery
 * run, backed by one raster map layer.
 */
export interface ImageryLegendCapture {
  layerId: string;
  /** Mosaic AOI names joined — the group header the capture sorts under. */
  areaLabel: string;
  /** e.g. "Nov 19 – 29, 2026" (the image dates), or "Mar 2026" (Planet) */
  dateLabel: string;
  /** e.g. "Sentinel-2 · cloud <20% · 6 scenes", or "Planet" */
  metaLabel: string;
  /** The capture on the map (one shows at a time). */
  live: boolean;
  thumbnailUrl?: string;
  /**
   * Client-rendered capture: its scenes and the area's bounds, for a
   * thumbnail cropped to the area (SceneThumbnail). Replaces thumbnailUrl.
   */
  thumbnail?: CaptureThumbnail;
}

export interface CaptureThumbnail {
  scenes: Scene[];
  bounds?: [number, number, number, number];
}

/**
 * The single "Satellite Imagery" legend section grouping every imagery
 * capture on the map. Summary fields (params/info/note/thumbnail) reflect
 * the live capture.
 */
export interface ImageryLegendGroup {
  kind: "imagery";
  id: string;
  title: string;
  opacity: number;
  subtitle: string;
  params: LegendParam[];
  info?: string;
  note?: string;
  /** The live provider's full metadata; when set, the info button opens the
   * metadata dialog instead of the `info` popover. */
  metadata?: ImageryMetadata;
  /** The live capture's start date, for the citation's image year. */
  imageDate?: string;
  captures: ImageryLegendCapture[];
  areaCount: number;
  /** show_imagery announced but its result not yet streamed. */
  updating: boolean;
  thumbnailUrl?: string;
  /** The live capture's scene thumbnail (client-rendered imagery). */
  thumbnail?: CaptureThumbnail;
  /**
   * Set when the live capture is rendered in the browser (Sentinel-2): its
   * request and its scene search status.
   */
  sentinel2?: { request: Sentinel2Request; status: CaptureStatus };
  /**
   * Set when the live capture is a Planet monthly mosaic: its layer and its
   * month (YYYY-MM), for the month Edit.
   */
  planet?: { layerId: string; month: string };
}

/** A renderable legend entry: a dataset layer card or the imagery group. */
export type LegendEntry = LegendLayer | ImageryLegendGroup;

export const isImageryGroup = (
  entry: LegendEntry
): entry is ImageryLegendGroup =>
  (entry as ImageryLegendGroup).kind === "imagery";

export type LayerActionArgs =
  | {
      action: "remove";
      payload: { id: string };
    }
  | {
      action: "opacity";
      payload: { id: string; opacity: number };
    }
  | {
      action: "reorder";
      payload: { layers: LegendEntry[] };
    }
  | {
      /** Show a Sentinel-2 capture for this request (the Edit popover). */
      action: "imagery-request";
      payload: { request: Sentinel2Request };
    }
  | {
      /** Show this Planet capture's area in another month (the month Edit). */
      action: "imagery-planet-month";
      payload: { id: string; month: string };
    }
  | {
      /** Put this capture on the map (the captures radio). */
      action: "imagery-select";
      payload: { id: string };
    }
  | {
      /** Remove one capture from the captures list. */
      action: "imagery-remove";
      payload: { id: string };
    };

export type LayerActionHandler = (args: LayerActionArgs) => void;
