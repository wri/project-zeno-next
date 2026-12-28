/**
 * Layer references: a public layer key and its parameters.
 *
 * Every dataset layer on the map carries the reference it was built from, so
 * the URL can hold the layer without tile URLs or dataset ids. On load the
 * backend resolves references to tiles (`POST /api/layers/resolve`) with the
 * same rules as the agent's `pick_dataset`, so a reload restores the years,
 * canopy and context layer that were on the map.
 */
import {
  DATASET_CARDS,
  type DatasetCardConfig,
} from "@/app/constants/datasets";
import type { Layer } from "@/app/store/layerManagerSlice";
import type { DatasetInfo } from "@/src/entities/dataset";
import { datasetMapLayers } from "@/app/utils/datasetLayerContext";
import type { LayerParamValue, LayerRef } from "@/app/utils/mapUrlState";
import { apiFetch } from "@/src/shared/api/api-client";

const DATASET_ID_BY_LAYER_KEY: Readonly<Record<string, number>> =
  Object.fromEntries(
    DATASET_CARDS.map((card) => [card.layerKey, card.dataset_id])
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
 * card's years, canopy and chosen sub-layer.
 */
export function layerRefFromCard(
  card: Pick<
    DatasetCardConfig,
    | "dataset_id"
    | "layerKey"
    | "threshold"
    | "defaultStartYear"
    | "defaultEndYear"
  >,
  selectedLayerName?: string
): LayerRef {
  const key = card.layerKey;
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
 * The map layers for a resolved reference, built by the same path as an
 * agent pick (`datasetMapLayers`): the primary layer first, then its context
 * layer. The primary layer carries the reference, with the effective
 * parameters the backend used.
 *
 * The resolver names no vector type or source layer for a context layer, and
 * the frontend catalogue holds only the style of one, so a context layer
 * always restores as raster.
 */
export function layersFromResolved(resolved: ResolvedLayer): Layer[] {
  const datasetId =
    resolved.dataset_id ?? DATASET_ID_BY_LAYER_KEY[resolved.key];
  if (datasetId === undefined) return [];
  const { canopy, sub } = resolved.params;
  const context = resolved.context_layer;
  const dataset: DatasetInfo = {
    dataset_id: datasetId,
    dataset_name: resolved.name,
    tile_url: resolved.layers[0]?.tile_url ?? "",
    layers: resolved.layers,
    selected_layer: typeof sub === "string" ? sub : undefined,
    context_layer: context?.name ?? null,
    context_layers: context
      ? [{ name: context.name, tile_url: context.tile_url }]
      : undefined,
    parameters:
      typeof canopy === "number"
        ? [{ name: "canopy_cover", values: [canopy] }]
        : undefined,
    start_date: resolved.start_date ?? undefined,
    end_date: resolved.end_date ?? undefined,
    layer_ref: { key: resolved.key, params: resolved.params },
  };
  return datasetMapLayers(dataset);
}

/**
 * Whether a layer is a dataset's primary layer that the URL can hold. Only
 * primary layers carry a `layerRef` (`buildDatasetLayers`).
 */
export function isUrlLayer(
  layer: Layer
): layer is Layer & { layerRef: LayerRef } {
  return !!layer.layerRef;
}
