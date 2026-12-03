import { format, isSameDay, isSameMonth, isValid, parseISO } from "date-fns";
import {
  buildDatesParam,
  formatDateRange,
} from "@/src/shared/lib/format-year-range/format-year-range";

import type { ImageryInfo, ImageryProvider } from "@/app/types/chat";
import type {
  ImageryLegendGroup,
  LegendParam,
} from "@/app/components/legend/types";
import type { Layer, Sentinel2Search } from "@/app/store/layerManagerSlice";
import {
  CAPTURE_STATUS_COPY,
  DEFAULT_MAX_CLOUD_COVER,
  decodeRecipe,
  droppedByLimits,
  SORT_LABELS,
  type CaptureStatus,
  type Scene,
  type SceneSummary,
  type Sentinel2Request,
} from "@/src/features/imagery";
import {
  PLANET_METADATA,
  type ImageryMetadata,
} from "@/app/constants/planet-metadata";

/**
 * Metadata driving an imagery legend entry — the ImageryState payload the
 * show_imagery tool writes to agent state, whether carried on an explorer map
 * layer or snapshotted into a dashboard map widget's config. Field names
 * follow the wire format (snake_case) so both consumers can pass their
 * payloads through unmapped.
 *
 * Everything is optional: payloads created before a field existed simply lack
 * it (item_count / acquired dates were omitted on mosaic cache hits before
 * wri/project-zeno#758), and since wri/project-zeno#800 fields a provider has
 * no value for arrive as explicit JSON null (Planet's monthly basemap has no
 * scene count, cloud stats or search constraints). This raw shape never
 * reaches the legend-string builders directly — `toImageryMeta` is the only
 * function that reads it, collapsing the nulls and legacy field names into
 * `ImageryMeta`.
 */
export type ImageryLegendMeta = Partial<
  Pick<
    ImageryInfo,
    | "provider"
    | "item_count"
    | "start_date"
    | "end_date"
    | "date_start"
    | "date_end"
    | "mean_cloud_cover"
    | "min_cloud_cover"
    | "max_cloud_cover_observed"
    | "target_date"
    | "window_days"
    | "max_cloud_cover"
    | "aoi_names"
  >
>;

/**
 * Fully-normalized imagery metadata used everywhere past the boundary: no
 * wire nulls, no legacy field-name duplication, provider always resolved.
 * `toImageryMeta` is the only function that reads `ImageryLegendMeta`'s raw
 * shape — everything below this line takes `ImageryMeta`.
 */
export interface ImageryMeta {
  provider: ImageryProvider;
  itemCount?: number;
  startDate?: string;
  endDate?: string;
  meanCloudCover?: number;
  targetDate?: string;
  windowDays?: number;
  maxCloudCover?: number;
  aoiNames: string[];
}

/**
 * Normalizes the wire-shaped `ImageryLegendMeta` to `ImageryMeta` — the one
 * place that treats null as absent, coalesces start_date/date_start (and
 * end_date/date_end), and defaults a missing provider to "sentinel-2". Call
 * this once where an imagery payload enters the app (showImageryTool,
 * buildImageryGroup); every other imagery function takes the result, never
 * the raw meta.
 */
export function toImageryMeta(meta: ImageryLegendMeta): ImageryMeta {
  return {
    // Absent on payloads written before wri/project-zeno#800, which were all
    // Sentinel-2.
    provider: meta.provider ?? "sentinel-2",
    itemCount: meta.item_count ?? undefined,
    startDate: meta.start_date ?? meta.date_start ?? undefined,
    endDate: meta.end_date ?? meta.date_end ?? undefined,
    meanCloudCover: meta.mean_cloud_cover ?? undefined,
    targetDate: meta.target_date ?? undefined,
    windowDays: meta.window_days ?? undefined,
    maxCloudCover: meta.max_cloud_cover ?? undefined,
    aoiNames: meta.aoi_names ?? [],
  };
}

/**
 * What a map layer keeps of its imagery payload: the parsed metadata plus the
 * mosaic id the legend and `view_context` identify it by. Built once where a
 * payload enters (`toLayerImagery`, `sentinel2Imagery`).
 */
export type LayerImagery = ImageryMeta & { mosaicId: string };

/** The layer's imagery from a wire payload (the agent's, or a saved widget's). */
export function toLayerImagery(
  info: ImageryLegendMeta & { mosaic_id: string }
): LayerImagery {
  return { ...toImageryMeta(info), mosaicId: info.mosaic_id };
}

/** The imagery with the acquired dates and counts of a scene search. */
export function withSceneSummary(
  imagery: LayerImagery,
  summary: SceneSummary
): LayerImagery {
  return {
    ...imagery,
    itemCount: summary.itemCount,
    startDate: summary.startDate,
    endDate: summary.endDate,
    meanCloudCover: summary.meanCloudCover,
  };
}

/**
 * The imagery of a client-rendered Sentinel-2 capture: the request's values,
 * and the search's dates and counts once it has run.
 */
export function sentinel2Imagery(
  request: Sentinel2Request,
  token: string,
  summary?: SceneSummary
): LayerImagery {
  const imagery: LayerImagery = {
    provider: "sentinel-2",
    mosaicId: token,
    targetDate: request.targetDate,
    windowDays: request.windowDays,
    maxCloudCover: request.maxCloudCover,
    aoiNames: request.aoiNames,
  };
  return summary ? withSceneSummary(imagery, summary) : imagery;
}

const IMAGERY_TOOL_NAMES: readonly string[] = [
  "show_imagery",
  "show_planet_imagery",
];

export function isImageryTool(toolName?: string): boolean {
  return toolName !== undefined && IMAGERY_TOOL_NAMES.includes(toolName);
}

export const IMAGERY_LAYER_ID_PREFIX = "imagery-";
export const IMAGERY_LEGEND_GROUP_ID = "imagery-group";
export const IMAGERY_LAYER_NAME = "Satellite Imagery";

/** Per-provider display strings: legend subtitle, the mosaic noun that opens
 * the info-popover sentence, and the imagery attribution. A provider with
 * `metadata` gets the full info dialog instead of the popover. */
const PROVIDER_DISPLAY: Record<
  ImageryProvider,
  {
    name: string;
    subtitle: string;
    mosaicNoun: string;
    attribution: string;
    metadata?: ImageryMetadata;
  }
> = {
  "sentinel-2": {
    name: "Sentinel-2",
    subtitle: "Sentinel-2 · True color",
    mosaicNoun: "Sentinel-2 true-color mosaic",
    attribution: "Contains modified Copernicus Sentinel data",
  },
  planet: {
    name: "Planet",
    subtitle: "Planet · Monthly mosaic",
    mosaicNoun: "Planet monthly true-color mosaic",
    attribution: "Imagery © Planet Labs PBC",
    metadata: PLANET_METADATA,
  },
};

/** The search window as shown to the user, e.g. "±30 days". */
function windowLabel(windowDays: number): string {
  return `±${windowDays} days`;
}

function providerDisplay(provider: ImageryProvider) {
  return PROVIDER_DISPLAY[provider];
}

/** Legend subtitle for a provider, e.g. "Sentinel-2 · True color". */
export function imagerySubtitle(provider: ImageryProvider): string {
  return providerDisplay(provider).subtitle;
}

/** Map-attribution line for a provider's imagery. */
export function imageryAttribution(provider: ImageryProvider): string {
  return providerDisplay(provider).attribution;
}

export function imageryLayerId(mosaicId: string): string {
  return `${IMAGERY_LAYER_ID_PREFIX}${mosaicId}`;
}

export function isImageryLayerId(id: string): boolean {
  return id.startsWith(IMAGERY_LAYER_ID_PREFIX);
}

function formatImageryDate(isoDate: string): string {
  try {
    return format(parseISO(isoDate), "MMM d, yyyy");
  } catch {
    return isoDate;
  }
}

// Compact acquired-date range, e.g. "May 28 – Jun 3, 2026", shared with the
// dataset legend's DATES chip.
function formatImageryDateRange(startIso: string, endIso: string): string {
  return (
    formatDateRange(startIso, endIso) ??
    `${formatImageryDate(startIso)} – ${formatImageryDate(endIso)}`
  );
}

/**
 * Capture-row image dates, e.g. "Nov 19 – 29, 2026" within one month and
 * "Nov 19, 2026" for one day; longer spans as the DATES chip writes them.
 */
function formatCaptureDateRange(startIso: string, endIso: string): string {
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  if (isValid(start) && isValid(end) && isSameMonth(start, end)) {
    return isSameDay(start, end)
      ? format(start, "MMM d, yyyy")
      : `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
  }
  return formatImageryDateRange(startIso, endIso);
}

/**
 * A cloud limit as the legend and the chat card write it, e.g. "<50%" ("< 50%"
 * with a gap, as the CLOUD chip has it). 100% filters no scene out
 * (buildSearchBody), so it reads "any".
 */
function cloudLimit(maxCloudCover: number, gap = ""): string {
  return maxCloudCover >= 100 ? "any" : `<${gap}${maxCloudCover}%`;
}

/** Legend/layer title, e.g. "Satellite Imagery (Jun 15, 2026)". */
export function imageryLayerTitle(targetDate?: string): string {
  if (!targetDate) return IMAGERY_LAYER_NAME;
  return `${IMAGERY_LAYER_NAME} (${formatImageryDate(targetDate)})`;
}

/**
 * The read-only chips under an imagery legend title. Each chip is omitted
 * when its metadata is missing (pre-#758 cache hits, old payloads).
 */
export function imageryLegendParams(meta: ImageryMeta): LegendParam[] {
  const params: LegendParam[] = [];
  if (meta.startDate && meta.endDate) {
    params.push(
      buildDatesParam(formatImageryDateRange(meta.startDate, meta.endDate))
    );
  }
  if (meta.windowDays !== undefined) {
    params.push({ label: "WINDOW", value: windowLabel(meta.windowDays) });
  }
  if (meta.maxCloudCover !== undefined) {
    params.push({ label: "CLOUD", value: cloudLimit(meta.maxCloudCover, " ") });
  }
  if (meta.aoiNames.length > 0) {
    params.push({ label: "AREA", value: meta.aoiNames.join(", ") });
  }
  return params;
}

/** The info-popover sentence for an imagery legend entry. */
export function imageryLegendInfo(meta: ImageryMeta): string {
  const { mosaicNoun, attribution } = providerDisplay(meta.provider);
  const scenes =
    meta.itemCount !== undefined
      ? ` built from ${meta.itemCount} scene${meta.itemCount === 1 ? "" : "s"}`
      : "";
  const closest = meta.targetDate
    ? ` closest to ${formatImageryDate(meta.targetDate)}`
    : "";
  const observed =
    meta.meanCloudCover !== undefined
      ? ` Mean observed cloud cover ${Math.round(meta.meanCloudCover)}%.`
      : "";
  return `${mosaicNoun}${scenes}${closest}.${observed} ${attribution}.`;
}

/**
 * A cautionary note shown when the search ran above the default cloud-cover
 * limit — partly obscured imagery is then expected and shouldn't read as a
 * rendering bug. Undefined when the default (or a stricter) limit applied.
 */
export function imageryCloudNote(meta: ImageryMeta): string | undefined {
  if (
    meta.maxCloudCover === undefined ||
    meta.maxCloudCover <= DEFAULT_MAX_CLOUD_COVER
  ) {
    return undefined;
  }
  return `Cloud limit raised to ${meta.maxCloudCover}%. The imagery may show clouds.`;
}

/**
 * Capture-row date. A Sentinel-2 capture shows the dates of its images
 * ("Nov 19 – 29, 2026"), and its target date ("Dec 3, 2026") while its
 * search runs or when it has no images. A Planet capture is a whole-month
 * mosaic, so it is labelled by its month ("Aug 2026") from the start date:
 * its target date is only the day the agent asked for, and is null when the
 * agent asked for the latest mosaic.
 */
export function captureDateLabel(meta: ImageryMeta): string {
  if (meta.provider === "planet" && meta.startDate) {
    try {
      return format(parseISO(meta.startDate), "MMM yyyy");
    } catch {
      return meta.startDate;
    }
  }
  if (meta.startDate && meta.endDate) {
    return formatCaptureDateRange(meta.startDate, meta.endDate);
  }
  return meta.targetDate ? formatImageryDate(meta.targetDate) : "";
}

export interface ImageryZoomTarget {
  zoom: number;
  /** Centre of the newest visible capture's AOI bounds, [lng, lat]. */
  center?: [number, number];
}

/**
 * Where to zoom so the visible imagery renders, while the map is zoomed out
 * past it. MapLibre draws nothing for a raster below its minzoom (Planet's is
 * 10), so the capture otherwise looks like it never loaded. Takes the highest
 * floor so every visible capture renders, centred on the newest capture's
 * bounds: the AOI the imagery was requested for. Undefined when all visible
 * imagery already renders, or before the map has a zoom.
 */
export function imageryZoomTarget(
  layers: Layer[],
  zoom: number | undefined
): ImageryZoomTarget | undefined {
  if (zoom === undefined) return undefined;
  // Newest first: showImageryTool orders the latest capture to the top.
  const visible = layers.filter(
    (l) => l.imagery && l.visible && l.minzoom !== undefined
  );
  if (visible.length === 0) return undefined;
  const target = Math.max(...visible.map((l) => l.minzoom as number));
  if (zoom >= target) return undefined;
  const bounds = visible.find((l) => l.bounds)?.bounds;
  return {
    zoom: target,
    center: bounds ? boundsExtent(bounds).center : undefined,
  };
}

/**
 * Longitude span and [lng, lat] centre of [west, south, east, north] bounds.
 * Bounds crossing the antimeridian have west > east, so the span wraps
 * through 180 rather than running the other way round the globe.
 */
function boundsExtent([west, south, east, north]: [
  number,
  number,
  number,
  number,
]): { lonSpan: number; center: [number, number] } {
  const lonSpan = west > east ? 360 - west + east : east - west;
  let lonCenter = west + lonSpan / 2;
  if (lonCenter > 180) lonCenter -= 360;
  return { lonSpan, center: [lonCenter, (south + north) / 2] };
}

/**
 * Fills a metadata citation's "[year of image]" (from the capture's date) and
 * "[DATE]" (the access date) placeholders. A placeholder with no value to fill
 * is left for the reader.
 */
export function imageryCitation(
  template: string,
  imageDate: string | undefined,
  accessedOn: Date
): string {
  let year: string | undefined;
  try {
    year = imageDate ? format(parseISO(imageDate), "yyyy") : undefined;
  } catch {
    year = undefined;
  }
  return template
    .replace("[year of image]", year ?? "[year of image]")
    .replace("[DATE]", format(accessedOn, "d MMMM yyyy"));
}

/**
 * Payload of an imagery-card chat widget: the streamed ImageryInfo plus,
 * for tiler imagery, a single-tile preview. A client-rendered capture's
 * card reads its live state (scenes, dates, thumbnail) from the map layer.
 */
export type ImageryCardData = ImageryInfo & { thumbnail_url?: string };

// Tight acquired-date range for the chat card, e.g. "Jun 12–16" within one
// month, "May 28 – Jun 3" across months, full dates across years.
function formatCardDateRange(startIso: string, endIso: string): string {
  try {
    const start = parseISO(startIso);
    const end = parseISO(endIso);
    if (format(start, "yyyy-MM") === format(end, "yyyy-MM")) {
      return format(start, "d") === format(end, "d")
        ? format(start, "MMM d")
        : `${format(start, "MMM d")}–${format(end, "d")}`;
    }
    if (format(start, "yyyy") === format(end, "yyyy")) {
      return `${format(start, "MMM d")} – ${format(end, "MMM d")}`;
    }
    return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
  } catch {
    return `${startIso} – ${endIso}`;
  }
}

/**
 * The Sentinel-2 request that an imagery payload's recipe token encodes, or
 * null for tiler imagery (Planet, or a Sentinel-2 id that is not a recipe).
 * A missing provider means Sentinel-2 (payloads from before project-zeno #800).
 */
export function clientImageryRequest(
  info: Pick<ImageryInfo, "provider" | "mosaic_id" | "aoi_names">
): Sentinel2Request | null {
  if ((info.provider ?? "sentinel-2") !== "sentinel-2") return null;
  return decodeRecipe(info.mosaic_id, info.aoi_names);
}

/**
 * The chat card's caption, e.g. "Jun 12–16 · cloud <50% · Sentinel-2".
 * Falls back to the target date when the acquired range is unknown; a
 * client capture's search state replaces the dates while it has none.
 */
export function imageryCardDescription(
  meta: ImageryMeta,
  status?: CaptureStatus
): string {
  const parts: string[] = [];
  const statusText =
    status && status !== "ok" ? CAPTURE_STATUS_COPY[status].card : undefined;
  if (statusText) {
    parts.push(statusText);
  } else if (meta.startDate && meta.endDate) {
    parts.push(formatCardDateRange(meta.startDate, meta.endDate));
  } else if (meta.targetDate) {
    parts.push(formatImageryDate(meta.targetDate));
  }
  if (meta.maxCloudCover !== undefined) {
    parts.push(`cloud ${cloudLimit(meta.maxCloudCover)}`);
  }
  parts.push(providerDisplay(meta.provider).name);
  return parts.join(" · ");
}

/**
 * Capture-row meta line: the provider, then the cloud limit and scene count
 * when known, e.g. "Sentinel-2 · cloud <50% · 9 scenes", or "Planet".
 */
export function captureMetaLabel(meta: ImageryMeta): string {
  const parts = [providerDisplay(meta.provider).name];
  if (meta.maxCloudCover !== undefined) {
    parts.push(`cloud ${cloudLimit(meta.maxCloudCover)}`);
  }
  if (meta.itemCount !== undefined) {
    parts.push(`${meta.itemCount} scene${meta.itemCount === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}

/**
 * Builds the single "Satellite Imagery" legend group from the imagery map
 * layers (one per show_imagery capture, newest first in the layer array).
 * Summary fields come from the live capture: the one on the map (one shows
 * at a time, see selectImageryCapture), else the newest. Returns null when
 * there is nothing to show. Shared by the explorer legend hook and the
 * dashboard map-widget legend.
 */
export function buildImageryGroup(
  imageryLayers: Layer[],
  updating: boolean
): ImageryLegendGroup | null {
  if (imageryLayers.length === 0 && !updating) return null;

  // -1 when nothing shows: the summary then follows the newest capture.
  const shownIndex = imageryLayers.findIndex((l) => l.visible);
  const liveIndex = Math.max(shownIndex, 0);
  const live = imageryLayers[liveIndex];
  const liveMeta = live?.imagery;
  const liveSentinel2 = live?.sentinel2;
  const captures = imageryLayers.map((layer, index) => {
    const meta = layer.imagery!;
    return {
      layerId: layer.id,
      areaLabel: meta.aoiNames.join(", ") || layer.name,
      dateLabel: captureDateLabel(meta),
      metaLabel: captureMetaLabel(meta),
      live: index === shownIndex,
      thumbnailUrl: captureThumbnailUrl(layer),
      ...(layer.sentinel2
        ? {
            thumbnail: {
              scenes: sentinel2Scenes(layer.sentinel2),
              bounds: layer.bounds,
            },
          }
        : {}),
    };
  });

  const liveCapture = captures[liveIndex];

  return {
    kind: "imagery",
    id: IMAGERY_LEGEND_GROUP_ID,
    title: IMAGERY_LAYER_NAME,
    subtitle: imagerySubtitle(liveMeta?.provider ?? "sentinel-2"),
    opacity: (live?.opacity ?? 1) * 100,
    params: [
      ...(liveMeta ? imageryLegendParams(liveMeta) : []),
      // Which scenes win, then the scene count, for imagery searched in the
      // browser.
      ...(liveSentinel2
        ? [
            {
              label: "ON TOP",
              value: SORT_LABELS[liveSentinel2.request.sort].toLowerCase(),
            },
            ...sceneCountParam(liveSentinel2),
          ]
        : []),
    ],
    info: liveMeta ? imageryLegendInfo(liveMeta) : undefined,
    note:
      (liveSentinel2 && sentinel2StatusNote(liveSentinel2.status)) ??
      (liveMeta ? imageryCloudNote(liveMeta) : undefined),
    metadata: liveMeta
      ? providerDisplay(liveMeta.provider).metadata
      : undefined,
    imageDate: liveMeta?.startDate,
    captures,
    areaCount: new Set(captures.map((c) => c.areaLabel)).size,
    // A client-rendered capture shows the updating state while its scene
    // search runs, as a tiler capture does while the agent builds it.
    updating: updating || liveSentinel2?.status === "searching",
    sentinel2: liveSentinel2
      ? { request: liveSentinel2.request, status: liveSentinel2.status }
      : undefined,
    thumbnailUrl: liveCapture?.thumbnailUrl,
    thumbnail: liveCapture?.thumbnail,
  };
}

/**
 * The SCENES chip of a client-rendered capture: how many scenes the map
 * draws, and how many the search found when the scene limits dropped some
 * ("24 of 130"). A low count tells the user that few scenes matched. None
 * while searching, or when the search did not run or failed.
 */
export function sceneCountParam(state: Sentinel2Search): LegendParam[] {
  if (state.status !== "ok" && state.status !== "no_scenes") return [];
  const shown = state.scenes.length;
  return [
    {
      label: "SCENES",
      value: droppedByLimits(state)
        ? `${shown} of ${state.found}`
        : String(shown),
    },
  ];
}

/** The scenes a capture draws: none while its search runs. */
export function sentinel2Scenes(state: Sentinel2Search): Scene[] {
  return state.status === "searching" ? [] : state.scenes;
}

/**
 * The legend note for a client-rendered capture whose search showed nothing.
 * Undefined while searching or when there are scenes.
 */
function sentinel2StatusNote(status: CaptureStatus): string | undefined {
  return status === "searching" || status === "ok"
    ? undefined
    : CAPTURE_STATUS_COPY[status].panel;
}

/**
 * A tiler capture's thumbnail: one tile of its mosaic. A client capture's
 * thumbnail is its `thumbnail` (scenes and bounds), not a URL.
 */
function captureThumbnailUrl(layer: Layer): string | undefined {
  return layer.tileUrl
    ? imageryThumbnailUrl(
        layer.tileUrl,
        layer.bounds,
        layer.minzoom,
        layer.maxzoom
      )
    : undefined;
}

/**
 * A single-tile preview URL for a mosaic, used as the legend/card thumbnail.
 * Picks the zoom whose tile is just smaller than the mosaic's extent (so the
 * preview is filled with imagery rather than empty margins), clamped to the
 * mosaic's zoom range, and takes the tile at the extent's centre.
 */
export function imageryThumbnailUrl(
  tileUrl: string,
  bounds?: [number, number, number, number],
  minzoom = 0,
  maxzoom = 22
): string | undefined {
  if (!bounds) return undefined;
  const [, south, , north] = bounds;
  const {
    lonSpan,
    center: [lonCenter, latCenter],
  } = boundsExtent(bounds);
  const latSpan = north - south;
  const maxSpan = Math.max(lonSpan, latSpan);
  if (!(maxSpan > 0)) return undefined;

  const zoom = Math.min(
    Math.max(Math.ceil(Math.log2(360 / maxSpan)), minzoom),
    maxzoom
  );

  const n = 2 ** zoom;
  const x = Math.min(Math.floor(((lonCenter + 180) / 360) * n), n - 1);
  const latRad = (latCenter * Math.PI) / 180;
  const y = Math.min(
    Math.max(
      Math.floor(
        ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) /
          2) *
          n
      ),
      0
    ),
    n - 1
  );

  return tileUrl
    .replace("{z}", String(zoom))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}
