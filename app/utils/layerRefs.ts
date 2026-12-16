/**
 * Layer references: a public layer key and its parameters.
 *
 * Every dataset layer on the map carries the reference it was built from, so
 * the URL can hold the layer without tile URLs or dataset ids. On load the
 * backend resolves references to tiles (`POST /api/layers/resolve`) with the
 * same rules as the agent's `pick_dataset`, so a reload restores the years,
 * canopy and context layer that were on the map.
 */
import type { DatasetCardConfig } from "@/app/constants/datasets";
import type { Layer } from "@/app/store/layerManagerSlice";
import {
  buildDatasetLayers,
  contextLayerIgnoresCanopy,
} from "@/app/utils/datasetLayerContext";
import type { LayerParamValue, LayerRef } from "@/app/utils/mapUrlState";
import { apiFetch } from "@/src/shared/api/api-client";

export type { LayerRef } from "@/app/utils/mapUrlState";

/**
 * The public key of each frontend dataset id. The backend owns the keys and
 * never gives a key to another layer, so this table only grows. 100 and 101
 * are the view layers with no backend dataset.
 */
export const LAYER_KEY_BY_DATASET_ID: Readonly<Record<number, string>> = {
  1: "land-cover",
  2: "grasslands",
  3: "natural-lands",
  4: "tcl",
  5: "tree-cover-gain",
  6: "forest-net-flux",
  7: "tree-cover",
  8: "tcl-drivers",
  10: "tcl-fires",
  11: "integrated-alerts",
  12: "lgms",
  100: "primary-forest",
  101: "intact-forest",
};

const DATASET_ID_BY_LAYER_KEY: Readonly<Record<string, number>> =
  Object.fromEntries(
    Object.entries(LAYER_KEY_BY_DATASET_ID).map(([id, key]) => [
      key,
      Number(id),
    ])
  );

// The layers that take a canopy threshold or a year range, as in the
// backend registry (GET /api/layers). The resolver refuses a parameter that
// a layer does not take.
const CANOPY_KEYS = new Set([
  "tcl",
  "tcl-fires",
  "tcl-drivers",
  "tree-cover",
  "forest-net-flux",
]);
const YEARS_KEYS = new Set(["tcl", "tcl-fires"]);

/**
 * The reference for a layer added from a catalog card: its key with the
 * card's years, canopy and chosen sub-layer. Undefined for a card with no
 * public key.
 */
export function layerRefFromCard(
  card: Pick<
    DatasetCardConfig,
    "dataset_id" | "threshold" | "defaultStartYear" | "defaultEndYear"
  >,
  selectedLayerName?: string
): LayerRef | undefined {
  const key = LAYER_KEY_BY_DATASET_ID[card.dataset_id];
  if (!key) return undefined;
  const params: Record<string, LayerParamValue> = {};
  if (
    YEARS_KEYS.has(key) &&
    card.defaultStartYear != null &&
    card.defaultEndYear != null
  ) {
    params.years = [card.defaultStartYear, card.defaultEndYear];
  }
  if (CANOPY_KEYS.has(key) && typeof card.threshold === "number") {
    params.canopy = card.threshold;
  }
  if (key === "lgms" && selectedLayerName) params.sub = selectedLayerName;
  return { key, params };
}

// ---------------------------------------------------------------------------
// The resolver

export interface ResolvedTileLayer {
  name: string;
  tile_url: string;
  title?: string | null;
  description?: string | null;
}

export interface ResolvedLayer {
  key: string;
  resolved: true;
  name: string;
  dataset_id: number | null;
  params: Record<string, LayerParamValue>;
  defaults: Record<string, LayerParamValue>;
  start_date?: string | null;
  end_date?: string | null;
  layers: ResolvedTileLayer[];
  context_layer?: ResolvedTileLayer | null;
  canopy_overlay?: ResolvedTileLayer | null;
}

export interface UnresolvedLayer {
  key: string;
  resolved: false;
  reason: "unknown_key" | "invalid_params";
  detail: string;
}

export type LayerResolution = ResolvedLayer | UnresolvedLayer;

/** Resolve references to tiles, one result for each, in the same order. */
export async function resolveLayerRefs(
  refs: LayerRef[]
): Promise<LayerResolution[]> {
  if (refs.length === 0) return [];
  const response = await apiFetch("/api/layers/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      layers: refs.map(({ key, params }) => ({ key, params })),
    }),
  });
  if (!response.ok) {
    throw new Error(
      `Failed to resolve layers: ${response.status} ${response.statusText}`
    );
  }
  const data = (await response.json()) as { layers: LayerResolution[] };
  return data.layers;
}

/**
 * The map layers for a resolved reference, built like an agent pick: the
 * primary layer first, then its context layer. The primary layer carries the
 * reference, with the effective parameters the backend used.
 */
export function layersFromResolved(resolved: ResolvedLayer): Layer[] {
  const datasetId =
    resolved.dataset_id ?? DATASET_ID_BY_LAYER_KEY[resolved.key];
  if (datasetId === undefined) return [];
  const canopy = resolved.params.canopy;
  const within =
    typeof resolved.params.within === "string" ? resolved.params.within : null;
  const sub =
    typeof resolved.params.sub === "string" ? resolved.params.sub : undefined;
  return buildDatasetLayers({
    datasetId,
    layerName: resolved.name,
    layers: resolved.layers.map((layer) => ({
      name: layer.name,
      tileUrl: layer.tile_url,
    })),
    selectedLayerName: sub,
    parameters:
      typeof canopy === "number" && !contextLayerIgnoresCanopy(within)
        ? { canopy_cover: canopy }
        : undefined,
    startDate: resolved.start_date ?? undefined,
    endDate: resolved.end_date ?? undefined,
    contextLayer: resolved.context_layer
      ? {
          name: resolved.context_layer.name,
          tileUrl: resolved.context_layer.tile_url,
        }
      : undefined,
    layerRef: { key: resolved.key, params: resolved.params },
  });
}

/** Whether a layer is a dataset's primary layer that the URL can hold. */
export function isUrlLayer(
  layer: Layer
): layer is Layer & { layerRef: LayerRef } {
  return !!layer.layerRef && !layer.parentLayerId;
}
