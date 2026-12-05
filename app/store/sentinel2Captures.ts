import turfBbox from "@turf/bbox";
import type { FeatureCollection } from "geojson";
import {
  SCENE_LIMITS,
  encodeRecipe,
  failedSearch,
  findScenes,
  toFeatureCollection,
  type SceneSearchResult,
  type Sentinel2Request,
} from "@/src/features/imagery";
import { fetchGeometry } from "@/app/utils/geometryClient";
import {
  imageryAttribution,
  imageryLayerId,
  imageryLayerTitle,
  sentinel2Imagery,
} from "@/app/utils/imagery";
import useMapStore from "./mapStore";
import {
  promoteImageryLayer,
  restoreImagery,
  type RemovedImagery,
} from "./chat-tools/imageryLayers";

/**
 * Client-rendered Sentinel-2 captures: the browser searches earth-search and
 * deck.gl draws the scenes' COGs (Sentinel2Layers in Map.tsx). Replaces the
 * backend's S3 mosaic + GFW tiler path.
 */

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
  const { addLayer } = useMapStore.getState();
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
  await searchCapture(id, request, token);
}

/**
 * Search a capture's scenes and fill them in, with its area's bounds and the
 * dates and counts of what it found. updateLayer is a no-op if the user
 * removed the capture meanwhile.
 */
async function searchCapture(
  id: string,
  request: Sentinel2Request,
  token: string
): Promise<void> {
  const { updateLayer } = useMapStore.getState();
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
  updateLayer(id, {
    sentinel2: { request, ...result },
    imagery: sentinel2Imagery(request, token, result.summary),
  });
}

/**
 * Undo "Remove all imagery" (restoreImagery), and search again for each
 * capture that was still searching: if its search ended while the capture
 * was off the map, the result was dropped, and it would search forever. A
 * second search for the same request is harmless.
 */
export function restoreImageryCaptures(removed: RemovedImagery): void {
  restoreImagery(removed);
  for (const layer of removed.layers) {
    if (layer.sentinel2?.status === "searching" && layer.imagery) {
      void searchCapture(
        layer.id,
        layer.sentinel2.request,
        layer.imagery.mosaicId
      );
    }
  }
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
