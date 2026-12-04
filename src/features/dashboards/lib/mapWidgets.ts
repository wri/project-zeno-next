import { DATASET_CARDS } from "@/app/constants/datasets";
import type { DatasetParameter, ImageryInfo } from "@/app/types/chat";
import { legendParameters } from "@/app/utils/datasetLayerContext";
import { patchPrimaryForestTileUrl } from "@/src/shared/lib/maplibre/primary-forest-tile-protocol";
import type { DateRange } from "@/src/shared/lib/iso-date";
import {
  clientImageryRequest,
  toLayerImagery,
  type ImageryLegendMeta,
  type LayerImagery,
} from "@/app/utils/imagery";
import { SCENE_LIMITS, type Sentinel2Request } from "@/src/features/imagery";
import type { DashboardAoi } from "../api/schemas";

/** The dashboard's area as a map body needs it: outline, label and viewport fit. */
export type MapAreaAoi = Pick<DashboardAoi, "source" | "src_id" | "name">;

/**
 * A renderable map-widget layer parsed from a `widget_type: "map"` config
 * (dashboards-map-widgets-handoff.md). Configs are self-contained snapshots:
 * exactly one of `config.dataset` / `config.imagery`, each carrying a fully
 * resolved `tile_url` to render directly — no catalog lookup. Client-rendered
 * Sentinel-2 imagery carries its search request (the recipe token in
 * `mosaic_id`) instead of a tile URL.
 */
export interface MapWidgetLayer {
  kind: "dataset" | "imagery";
  /** Card header: `config.title` override, else a kind-specific fallback. */
  title: string;
  /** Raster tiles to draw. Empty for client-rendered imagery (`sentinel2`). */
  tileUrl: string;
  /**
   * Imagery kind: the lowest map zoom the imagery draws at. Below it the map
   * shows nothing, so the widget warns.
   */
  minZoom?: number;
  /**
   * Set on Sentinel-2 imagery, which renders in the browser:
   * the request decoded from the recipe token in `mosaic_id`. The widget
   * searches the scenes and draws them with deck.gl.
   */
  sentinel2?: Sentinel2Request;
  /**
   * Imagery kind: the saved imagery snapshot (provider, recipe values,
   * dates), for the widget's imagery legend.
   */
  imagery?: LayerImagery;
  /** The active context sub-layer: its tiles render beneath the main layer. */
  context?: { tileUrl: string; name: string };
  // Dataset-kind fields that drive the widget's legend (DashboardMapLegend).
  datasetId?: number;
  /** The legend's parameter chips, settled by `legendParameters`. */
  parameters?: Record<string, unknown>;
  startDate?: string;
  endDate?: string;
}

/** A non-blank string from an unchecked config value, else undefined. */
export const str = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

// Config parameters are `[{ name, values }]` (per the handoff), unchecked.
function configParameters(parameters: unknown): DatasetParameter[] {
  return (Array.isArray(parameters) ? parameters : []).filter(
    (p): p is DatasetParameter =>
      !!p &&
      typeof p === "object" &&
      typeof (p as { name?: unknown }).name === "string" &&
      Array.isArray((p as { values?: unknown }).values)
  );
}

/**
 * Parses a map widget's config into a renderable layer, or null when there is
 * nothing to render (no dataset/imagery sub-object, or no tile_url — the
 * caller shows a placeholder). The backend validates these on create, so null
 * here means a malformed or future config shape.
 */
export function mapWidgetLayer(
  config: Record<string, unknown>
): MapWidgetLayer | null {
  const titleOverride = str(config.title);

  const dataset = config.dataset;
  if (dataset && typeof dataset === "object") {
    const d = dataset as Record<string, unknown>;
    const tileUrl = str(d.tile_url);
    if (!tileUrl) return null;

    // Resolve the active context layer by name. Raster-only: vector (MVT)
    // context layers need a source_layer the persisted config doesn't carry.
    let context: MapWidgetLayer["context"];
    const activeName = str(d.context_layer);
    if (activeName && Array.isArray(d.context_layers)) {
      const entry = d.context_layers.find(
        (l): l is Record<string, unknown> =>
          !!l &&
          typeof l === "object" &&
          (l as { name?: unknown }).name === activeName
      );
      const entryUrl = str(entry?.tile_url);
      if (entryUrl) {
        context = {
          tileUrl: patchPrimaryForestTileUrl(entryUrl),
          name: activeName,
        };
      }
    }

    // Settled as the explorer settles them, keyed off the snapshot's context
    // layer, not whether its tiles resolved: the main tile ignores canopy
    // either way.
    const parameters = legendParameters(
      configParameters(d.parameters),
      activeName,
      DATASET_CARDS.find((card) => card.dataset_id === d.dataset_id)?.threshold
    );
    const startDate = str(d.start_date);
    const endDate = str(d.end_date);

    return {
      kind: "dataset",
      title: titleOverride ?? str(d.dataset_name) ?? "Map layer",
      tileUrl: patchPrimaryForestTileUrl(tileUrl),
      ...(context ? { context } : {}),
      ...(typeof d.dataset_id === "number" ? { datasetId: d.dataset_id } : {}),
      ...(parameters ? { parameters } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    };
  }

  const imagery = config.imagery;
  if (imagery && typeof imagery === "object") {
    const im = imagery as Record<string, unknown>;
    const targetDate = str(im.target_date);
    const info = imageryInfo(im);
    const title =
      titleOverride ??
      (targetDate ? `Sentinel-2 imagery, ${targetDate}` : "Sentinel-2 imagery");
    // Sentinel-2 renders in the browser from the recipe token in
    // mosaic_id, also for widgets saved with a tile URL to a server mosaic.
    const request = clientImageryRequest(info);
    if (request) {
      return {
        kind: "imagery",
        title,
        tileUrl: "",
        minZoom: SCENE_LIMITS.minZoom,
        sentinel2: request,
        imagery: toLayerImagery(info),
      };
    }
    const tileUrl = str(im.tile_url);
    if (!tileUrl) return null;
    const minZoom =
      typeof im.min_zoom === "number" && Number.isFinite(im.min_zoom)
        ? im.min_zoom
        : undefined;
    return {
      kind: "imagery",
      title,
      tileUrl,
      ...(minZoom !== undefined ? { minZoom } : {}),
      imagery: toLayerImagery(info),
    };
  }

  return null;
}

/** The legend's view of an imagery snapshot; unknown or bad values drop out. */
function imageryInfo(
  im: Record<string, unknown>
): ImageryLegendMeta & Pick<ImageryInfo, "mosaic_id" | "aoi_names"> {
  const num = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? v : undefined;
  return {
    provider: str(im.provider) === "planet" ? "planet" : "sentinel-2",
    mosaic_id: str(im.mosaic_id) ?? "",
    target_date: str(im.target_date),
    window_days: num(im.window_days),
    max_cloud_cover: num(im.max_cloud_cover),
    start_date: str(im.start_date),
    end_date: str(im.end_date),
    aoi_names: Array.isArray(im.aoi_names)
      ? im.aoi_names.filter((n): n is string => typeof n === "string")
      : [],
  };
}

/**
 * The reserved `config.viewport` manual override — the backend never writes
 * it, but per the handoff it wins over the AOI fit when present. Only a
 * `bbox: [west, south, east, north]` shape is honoured.
 */
export function mapWidgetViewportBbox(
  config: Record<string, unknown>
): [number, number, number, number] | undefined {
  const viewport = config.viewport;
  if (!viewport || typeof viewport !== "object") return undefined;
  const bbox = (viewport as { bbox?: unknown }).bbox;
  if (
    Array.isArray(bbox) &&
    bbox.length === 4 &&
    bbox.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    return bbox as [number, number, number, number];
  }
  return undefined;
}

/**
 * Sets one query parameter on a tile URL template, in place when present and
 * appended otherwise. A string edit on purpose: `new URL()` would percent-
 * encode the `{z}/{x}/{y}` placeholders in the path.
 */
function withQueryParam(url: string, key: string, value: string): string {
  const present = new RegExp(`([?&])${key}=[^&#]*`);
  if (present.test(url)) return url.replace(present, `$1${key}=${value}`);
  return `${url}${url.includes("?") ? "&" : "?"}${key}=${value}`;
}

/**
 * A dated layer for a period: the snapshot's tile URL with its
 * `start_date`/`end_date` rewritten (the integrated alerts tile service reads
 * them as query parameters, and the snapshot already carries the build-time
 * pair), and the legend's dates to match. A snapshot whose URL lacks the
 * parameters gets them appended rather than drawing every alert since the
 * dataset began. The context sub-layer carries no dates and is left alone.
 */
export function withTileDates(
  layer: MapWidgetLayer,
  range: DateRange
): MapWidgetLayer {
  return {
    ...layer,
    tileUrl: withQueryParam(
      withQueryParam(layer.tileUrl, "start_date", range.start),
      "end_date",
      range.end
    ),
    startDate: range.start,
    endDate: range.end,
  };
}
