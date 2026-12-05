import type { FeatureCollection } from "geojson";
import { todayIso } from "@/src/shared/lib/iso-date";
import {
  SEARCH_ITEM_CAP,
  areaKm2,
  buildSearchBody,
  searchGeometry,
} from "../lib/search";
import { encodeRecipe, type Sentinel2Request } from "../model/request";
import {
  SCENE_LIMITS,
  itemsToScenes,
  selectScenes,
  summarizeScenes,
  type CaptureStatus,
  type Scene,
  type SceneSummary,
} from "../model/scenes";
import { searchStac } from "./earth-search";

export interface SceneSearchResult {
  status: Exclude<CaptureStatus, "searching">;
  scenes: Scene[];
  summary: SceneSummary;
  /** Items the STAC search returned, before the scene limits. */
  found: number;
  /**
   * Every scene the search returned, in search order, before the scene
   * limits. The focus editor shows them all and marks the ones in `scenes`.
   */
  candidates: Scene[];
}

/** A search that found nothing because it could not run. */
export function failedSearch(status: "too_large" | "error"): SceneSearchResult {
  return {
    status,
    scenes: [],
    summary: { itemCount: 0 },
    found: 0,
    candidates: [],
  };
}

/** Whether the scene limits dropped some of the scenes the search found. */
export function droppedByLimits(
  result: Pick<SceneSearchResult, "scenes" | "found">
): boolean {
  return result.found > result.scenes.length;
}

// One search per recipe per session: thread replay, the legend preview and
// re-applying the same filters all reuse it. Failed searches are dropped so
// a retry runs again.
const cache = new Map<string, Promise<SceneSearchResult>>();

/**
 * Search earth-search for a request's scenes over its AOI and apply the
 * scene limits. Never rejects: an error is a result with status "error".
 */
export function findScenes(
  request: Sentinel2Request,
  aoi: FeatureCollection
): Promise<SceneSearchResult> {
  const key = encodeRecipe(request);
  const cached = cache.get(key);
  if (cached) return cached;

  const run = async (): Promise<SceneSearchResult> => {
    if (areaKm2(aoi) > SCENE_LIMITS.maxAreaKm2) {
      return failedSearch("too_large");
    }
    const geometry = searchGeometry(aoi);
    if (!geometry) return failedSearch("error");
    const items = await searchStac(
      buildSearchBody(request, geometry, todayIso()),
      // Every item of the window, not request.maxItems: coverage needs
      // every MGRS tile's scenes before the per-tile selection.
      SEARCH_ITEM_CAP
    );
    const scenes = selectScenes(
      items,
      request.targetDate,
      SCENE_LIMITS,
      request.sort
    );
    return {
      status: scenes.length > 0 ? "ok" : "no_scenes",
      scenes,
      summary: summarizeScenes(scenes),
      found: items.length,
      candidates: itemsToScenes(items),
    };
  };

  const promise = run().catch((error: unknown) => {
    console.warn("Sentinel-2 scene search failed", error);
    cache.delete(key);
    return failedSearch("error");
  });
  cache.set(key, promise);
  return promise;
}
