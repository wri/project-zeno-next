import type { DatasetInfo, DatasetParameter } from "@/src/entities/dataset";
import {
  DATASET_CARDS,
  CONTEXT_LAYER_METADATA,
} from "@/app/constants/datasets";
import type { Layer } from "@/app/store/layerManagerSlice";
import type { LayerRef } from "@/app/utils/mapUrlState";
import { patchPrimaryForestTileUrl } from "@/src/shared/lib/maplibre/primary-forest-tile-protocol";

// One of a dataset's primary, mutually exclusive data layers (see
// DatasetLayer in src/entities/dataset/model/dataset.ts).
export interface DatasetLayerEntry {
  name: string;
  tileUrl: string;
  // Falls back to the spec's dataset-level startDate/endDate when a layer
  // doesn't declare its own (true for every dataset today, including LGMS's
  // two placeholder layers — see the TODO in datasets.ts).
  startDate?: string;
  endDate?: string;
  // Position among the catalog card's layers, which the map-layer id is keyed
  // to. Set when the list may hold only some of them (the layer resolver
  // returns just the chosen one); otherwise the position in the list is used.
  catalogIndex?: number;
}

// Maps a backend/catalog layer's wire shape ({name, tile_url, start_date?,
// end_date?}) to DatasetLayerEntry, in the dataset's *canonical* order (the
// static DATASET_CARDS declaration) rather than whatever order the backend
// sent — buildDatasetLayers keys each layer's map-layer id off its catalog
// position, and CatalogPanel derives the same ids from the catalog's own
// (always-canonical) order, so the two would desync if the position in a
// differently-ordered or partial backend array were used as-is. Falls back to
// the backend's order for a dataset the catalog doesn't declare `layers` for.
// The one place this
// conversion lives, so pickDatasetTool, nudgeDataset and the static
// DATASET_CARDS catalog can't drift out of sync with each other or with
// buildDatasetLayers.
export function toLayerEntries(
  layers:
    | {
        name: string;
        tile_url: string;
        start_date?: string;
        end_date?: string;
      }[]
    | undefined,
  datasetId?: number
): DatasetLayerEntry[] | undefined {
  if (!layers) return undefined;
  const canonicalNames = DATASET_CARDS.find(
    (c) => c.dataset_id === datasetId
  )?.layers?.map((l) => l.name);
  const ordered = canonicalNames
    ? [...layers].sort(
        (a, b) =>
          canonicalNames.indexOf(a.name) - canonicalNames.indexOf(b.name)
      )
    : layers;
  return ordered.map((l) => ({
    name: l.name,
    tileUrl: l.tile_url,
    startDate: l.start_date,
    endDate: l.end_date,
    catalogIndex: canonicalNames?.includes(l.name)
      ? canonicalNames.indexOf(l.name)
      : undefined,
  }));
}

// The map layer id for one of a dataset's declared layers. The primary
// (index 0) layer keeps the plain `dataset-${id}` id — legend/removeDatasetLayers/
// exportToAI key off `datasetId`, not this string, but call sites that also
// need the concrete id (e.g. CatalogPanel) must derive it the same way
// buildDatasetLayers does, so this is the one place that formula lives.
export function datasetLayerId(
  datasetId: number,
  index: number,
  name: string
): string {
  return index === 0 ? `dataset-${datasetId}` : `dataset-${datasetId}-${name}`;
}

// Minimal description of a dataset's map presence. Produced by the dataset-card
// / pick_dataset helpers and consumed by buildDatasetLayers, which adds the
// dataset's layer(s) to the map.
export interface DatasetLayerSpec {
  datasetId: number;
  // The dataset's primary layer(s), most datasets have exactly one, LGMS has
  // two (agriculture, lulucf). Always used over `layerName`/`tileUrl` when
  // non-empty.
  layers?: DatasetLayerEntry[];
  // Name of the one entry in `layers` to render when there's more than one;
  // the others are not added to the map at all (so they stay out of the
  // legend and the layer list). Ignored when there's only one layer.
  selectedLayerName?: string;
  layerName?: string;
  tileUrl?: string;
  parameters?: Record<string, unknown>;
  startDate?: string;
  endDate?: string;
  contextLayer?: { name: string; tileUrl: string; sourceLayer?: string };
  layerRef?: LayerRef;
}

/**
 * Builds the managed map layers for a dataset: exactly one raster layer —
 * the entry named by `spec.selectedLayerName` (or the first entry) when the
 * dataset declares several, otherwise its single layer from `spec.layers` or
 * `spec.layerName`/`spec.tileUrl` — plus an optional context sub-layer (e.g.
 * Primary Forests beneath Tree Cover Loss) attached beneath it.
 *
 * A multi-layer dataset's unselected layers are deliberately NOT added: the
 * map, legend and layer list only ever show the one layer in play.
 *
 * Layers are returned primary-first so callers can `forEach(addLayer)`:
 * addLayer appends, so the primary layer keeps index 0 and DynamicTileLayers
 * renders it on top of its context sub-layer. Returns [] when there is no
 * layer to render.
 */
export function buildDatasetLayers(spec: DatasetLayerSpec): Layer[] {
  // The `spec.tileUrl` branch is dead for the live pick_dataset path — the
  // backend's DatasetSelectionResult.layers is always populated (auto-derived
  // from tile_url server-side when the yml has no explicit `layers`; see
  // get_dataset_layers in pick_dataset/tool.py). It stays load-bearing here
  // because this function is also called from the static DATASET_CARDS
  // catalog-browse path (datasetCardLayers), where only LGMS has been
  // migrated to declare `layers` — every other card still only sets
  // `tile_url`.
  const entries: DatasetLayerEntry[] =
    spec.layers && spec.layers.length > 0
      ? spec.layers
      : spec.tileUrl
        ? [
            {
              name: spec.layerName || String(spec.datasetId),
              tileUrl: spec.tileUrl,
            },
          ]
        : [];
  if (entries.length === 0) return [];

  // When a dataset declares multiple layers, only the selected one is
  // rendered — the others aren't added to the map at all, so they stay out
  // of the legend and the layer list. The user switches between them via the
  // catalog panel / a new pick_dataset turn, which rebuilds this list.
  const selectedIndex = Math.max(
    0,
    entries.findIndex((e) => e.name === spec.selectedLayerName)
  );
  const selected = entries[selectedIndex];
  // The catalog's own index, so the id matches the one CatalogPanel derives
  // even when entries holds only some of the dataset's layers. Entries built
  // from a card are the full list, where the two indexes are the same.
  const primaryLayerId = datasetLayerId(
    spec.datasetId,
    selected.catalogIndex ?? selectedIndex,
    selected.name
  );
  const layers: Layer[] = [
    {
      id: primaryLayerId,
      name: selected.name,
      type: "raster",
      visible: true,
      // Standalone Primary Forests card: same black-background PNGs as the
      // context sub-layer, so it needs the same pf:// patch.
      tileUrl: patchPrimaryForestTileUrl(selected.tileUrl),
      datasetId: spec.datasetId,
      parameters: spec.parameters,
      startDate: selected.startDate ?? spec.startDate,
      endDate: selected.endDate ?? spec.endDate,
      layerRef: spec.layerRef,
    },
  ];

  if (spec.contextLayer) {
    const ctx = spec.contextLayer;
    const isVector = !!ctx.sourceLayer;
    layers.push({
      id: `dataset-${spec.datasetId}-ctx-${ctx.name}`,
      name: ctx.name,
      type: isVector ? "vector" : "raster",
      visible: true,
      tileUrl: ctx.tileUrl,
      sourceLayer: ctx.sourceLayer,
      vectorStyle: isVector
        ? CONTEXT_LAYER_METADATA[ctx.name]?.vectorStyle
        : undefined,
      datasetId: spec.datasetId,
      parentLayerId: primaryLayerId,
    });
  }

  return layers;
}

/**
 * The map layers for a dataset. pick_dataset and the dataset-choice nudge
 * add them; pull_data rebuilds them when it analysed another date range, and
 * patches the ones already on the map.
 */
export function datasetMapLayers(dataset: DatasetInfo): Layer[] {
  return buildDatasetLayers({
    datasetId: dataset.dataset_id,
    layerName: dataset.dataset_name,
    tileUrl: dataset.tile_url,
    layers: toLayerEntries(dataset.layers, dataset.dataset_id),
    selectedLayerName: dataset.selected_layer,
    ...getDatasetLayerContextProps(dataset), // contextLayer / parameters / start+end dates
    layerRef: dataset.layer_ref ?? undefined,
  });
}

// Whether the map legend leaves out the canopy cover threshold under a context
// layer. The analytics API now takes a threshold alongside the natural forest
// filter (the backend sends 10% by default since wri/project-zeno#860), and
// analysis chips show the one recorded, so the legend hiding it is a known
// inconsistency for the legend work to settle.
export function contextLayerIgnoresCanopy(
  contextLayer: string | null | undefined
): boolean {
  return contextLayer === "natural_forest";
}

/**
 * The legend's parameter chips as a `{ name: firstValue }` record, e.g.
 * `{ canopy_cover: 30 }`. Explicit parameters are authoritative; with none,
 * the default canopy threshold, so the legend can still describe the
 * rendered tile. Neither applies `canopy_cover` under a context layer whose
 * analysis ignores it. Undefined when there is nothing to show.
 */
export function legendParameters(
  parameters: readonly DatasetParameter[],
  contextLayer: string | null | undefined,
  defaultCanopyCover: number | null | undefined
): Record<string, unknown> | undefined {
  const ignoresCanopy = contextLayerIgnoresCanopy(contextLayer);
  const entries = parameters
    .filter((p) => Array.isArray(p.values) && p.values.length > 0)
    .filter((p) => !(ignoresCanopy && p.name === "canopy_cover"))
    .map((p) => [p.name, p.values[0]] as const);
  if (entries.length > 0) return Object.fromEntries(entries);
  return !ignoresCanopy && typeof defaultCanopyCover === "number"
    ? { canopy_cover: defaultCanopyCover }
    : undefined;
}

/**
 * Derives the map layer props needed to add a dataset to the map and legend.
 *
 * Returns three things:
 *  - `contextLayer` — optional sub-layer rendered beneath the main dataset
 *    (e.g. Primary Forests mask under Tree Cover Loss). Resolved from
 *    `dataset.context_layer` + `dataset.context_layers[]`.
 *  - `parameters` — key/value record of display parameters shown as legend
 *    chips (e.g. `{ canopy_cover: 30 }`). Backend-supplied values take
 *    priority; falls back to `dataset.threshold` then the card default in
 *    `DATASET_CARDS`. Will be `undefined` if the dataset has no threshold.
 *    Never carries `canopy_cover` under a context layer that ignores it
 *    (see contextLayerIgnoresCanopy).
 *  - `startDate` / `endDate` — ISO date strings forwarded from the backend,
 *    shown as the YEAR/YEARS chip in the legend.
 */
export function getDatasetLayerContextProps(dataset: DatasetInfo) {
  // In the example of primary_forest, context_layer is "primary_forest" and context_layers is an array of context layers.
  // ctxMeta is the metadata for the context layer such as name, tile_url, description, legend, parameters, start_date, end_date.
  const ctxName = dataset.context_layer ?? null;
  const ctxMeta = ctxName
    ? dataset.context_layers?.find((c) => c.name === ctxName)
    : undefined;

  const datasetDefaults = DATASET_CARDS.find(
    (d) =>
      d.dataset_id === dataset.dataset_id ||
      d.dataset_name === dataset.dataset_name
  );
  const parameters = legendParameters(
    dataset.parameters ?? [],
    ctxName,
    dataset.threshold ?? datasetDefaults?.threshold
  );

  const isVector =
    ctxMeta?.type === "vector" ||
    (!!ctxMeta?.source_layer && ctxMeta.source_layer.length > 0);

  return {
    contextLayer: ctxMeta?.tile_url
      ? {
          name: ctxMeta.name,
          // TODO: the pf:// protocol wrapper is a client-side hack to composite
          // alpha on Primary Forest PNGs whose source tiles have a black
          // background. This should either be generalised into a declarative
          // per-layer flag (e.g. `requiresAlphaComposite: true` on
          // ContextLayerMetadata) or eliminated by serving pre-composited tiles
          // from the backend. Until then, only raster URLs go through this patch.
          tileUrl: isVector
            ? ctxMeta.tile_url
            : patchPrimaryForestTileUrl(ctxMeta.tile_url),
          sourceLayer: isVector
            ? (ctxMeta.source_layer ?? undefined)
            : undefined,
        }
      : undefined,
    parameters,
    startDate: dataset.start_date,
    endDate: dataset.end_date,
  };
}
