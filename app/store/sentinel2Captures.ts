import turfBbox from "@turf/bbox";
import type { FeatureCollection } from "geojson";
import {
  IMAGERY_FOCUS_FLAG,
  SCENE_LIMITS,
  encodeRecipe,
  failedSearch,
  findScenes,
  toFeatureCollection,
  type SceneSearchResult,
  type Sentinel2Request,
} from "@/src/features/imagery";
import { isFeatureEnabled } from "@/src/shared/lib/feature-flags";
import { fetchGeometry } from "@/app/utils/geometryClient";
import {
  imageryAttribution,
  imageryLayerId,
  imageryLayerTitle,
  sentinel2Imagery,
} from "@/app/utils/imagery";
import useMapStore from "./mapStore";
import { promoteImageryLayer } from "./chat-tools/imageryLayers";

/**
 * Client-rendered Sentinel-2 captures: the browser searches earth-search and
 * deck.gl draws the scenes' COGs (Sentinel2Layers in Map.tsx). Replaces the
 * backend's S3 mosaic + GFW tiler path.
 */

/** True when the user may edit imagery (`?ff=imagery-focus`). */
export function isImageryFocusEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    isFeatureEnabled(
      new URLSearchParams(window.location.search),
      IMAGERY_FOCUS_FLAG
    )
  );
}

/**
 * The request's AOIs as one FeatureCollection: from the map's geometry
 * registry when pick_aoi already loaded them, else from the geometry API.
 */
async function loadAoiGeometry(
  request: Sentinel2Request
): Promise<FeatureCollection> {
  const registry = useMapStore.getState().geoJsonRegistry;
  const shapes = await Promise.all(
    request.aois.map(async ({ source, srcId }) => {
      const entry = registry.find(
        (e) => e.ref.source === source && (e.ref.srcId ?? e.srcId) === srcId
      );
      if (entry) return entry.data;
      return (await fetchGeometry(source, srcId)).geometry;
    })
  );
  return toFeatureCollection(shapes);
}

/**
 * Add (or re-show) the capture for a request, make it the live capture and
 * search its scenes. The layer appears at once in the "searching" state; the
 * scenes, scene count and dates follow when the search returns. The layer id
 * is the recipe token, so the same request (from the agent or the legend)
 * always upserts the same layer.
 */
export async function showSentinel2Capture(
  request: Sentinel2Request,
  /**
   * The capture's id (recipe token) when it came with one: the agent's
   * mosaic_id. Kept as is, so the chat card finds the layer even when the
   * token does not re-encode identically (e.g. an older numeric src_id).
   */
  token: string = encodeRecipe(request)
): Promise<void> {
  const id = imageryLayerId(token);
  const { addLayer, updateLayer } = useMapStore.getState();
  const existing = useMapStore.getState().layers.find((l) => l.id === id);

  addLayer({
    id,
    name: imageryLayerTitle(request.targetDate),
    type: "raster",
    visible: true,
    opacity: existing?.opacity,
    minzoom: SCENE_LIMITS.minZoom,
    bounds: existing?.bounds,
    attribution: imageryAttribution("sentinel-2"),
    imagery: existing?.imagery ?? sentinel2Imagery(request, token),
    // Re-showing a capture keeps its scenes; a failed one searches again.
    sentinel2:
      existing?.sentinel2 && existing.sentinel2.status !== "error"
        ? existing.sentinel2
        : { request, status: "searching" },
  });
  promoteImageryLayer(id);

  let aoi: FeatureCollection;
  try {
    aoi = await loadAoiGeometry(request);
  } catch (error) {
    console.warn("Imagery AOI geometry unavailable", error);
    updateLayer(id, { sentinel2: { request, ...failedSearch("error") } });
    return;
  }

  const [west, south, east, north] = turfBbox(aoi);
  // Bounds before the search, so the map can mark the area while it runs.
  updateLayer(id, { bounds: [west, south, east, north] });
  const result = await findScenes(request, aoi);
  // updateLayer is a no-op if the user removed the capture meanwhile.
  updateLayer(id, {
    sentinel2: { request, ...result },
    imagery: sentinel2Imagery(request, token, result.summary),
  });
}

/** What a request would show, for the legend's Edit popover. */
export async function previewSentinel2(
  request: Sentinel2Request
): Promise<SceneSearchResult> {
  try {
    return await findScenes(request, await loadAoiGeometry(request));
  } catch {
    return failedSearch("error");
  }
}

/** A request's full search result and its area's bounds, for the focus editor. */
export async function searchSentinel2(request: Sentinel2Request): Promise<{
  result: SceneSearchResult;
  bounds: [number, number, number, number];
}> {
  const aoi = await loadAoiGeometry(request);
  const [west, south, east, north] = turfBbox(aoi);
  return {
    result: await findScenes(request, aoi),
    bounds: [west, south, east, north],
  };
}
