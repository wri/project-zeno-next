import { format } from "date-fns";

import { DATASET_BY_ID } from "@/app/constants/datasets";
import {
  findRegistryEntry,
  isAreaLayer,
  type GeoJsonEntry,
  type Layer,
} from "@/app/store/layerManagerSlice";
import { selectionLabel } from "@/app/store/chat-tools/pickAoi";
import type { AOI } from "@/src/entities/aoi";
import type {
  MessageContext,
  StreamMessage,
  UiContext,
} from "@/src/entities/chat";

// Per-slot identity of the context last sent to the backend on a thread. Used
// to send each slot only when it changes (the `/api/chat` `ui_context` is
// non-idempotent, so the client deduplicates). `null` means "nothing for this
// slot has been sent yet".
export interface ContextKeys {
  aoi: string | null; // aoiContextKey of the first area layer
  // datasetId plus the active sublayer names, e.g. "12:agriculture,lulucf",
  // so toggling a sublayer on/off re-announces context to the agent.
  dataset: string | null;
  daterange: string | null; // "start|end"
}

export const emptyContextKeys = (): ContextKeys => ({
  aoi: null,
  dataset: null,
  daterange: null,
});

/**
 * A slot key meaning "the agent may hold a selection the map does not know":
 * after a thread load, or after an agent pick made off the map. It never
 * equals a real key, so the next message from the map announces the slot,
 * or clears it when the map has nothing for it.
 */
export const UNKNOWN_CONTEXT_KEY = "?unknown";

export const unknownContextKeys = (): ContextKeys => ({
  aoi: UNKNOWN_CONTEXT_KEY,
  dataset: UNKNOWN_CONTEXT_KEY,
  daterange: UNKNOWN_CONTEXT_KEY,
});

// The `aoi` slot's identity key: the selection name plus its first area's id.
// The name alone is not an identity: unnamed concession parcels share one
// ("Mining concession, IDN"), so clicking a second one would not re-announce
// the area and the agent would keep analysing the first. Shared by
// deriveContext and chatStore's pick_aoi fold, which must agree on it.
export const aoiContextKey = (
  name: string,
  aoi?: { source?: string; src_id?: string }
): string => (aoi?.src_id ? `${name}|${aoi.source}:${aoi.src_id}` : name);

// The `dataset` slot's identity key. Only a dataset that *declares* more than
// one layer carries sublayer names in the key — an ordinary single-layer
// dataset is already fully identified by its id — so toggling a sibling
// layer on/off re-announces context, but a single-layer dataset's key stays
// stable. Shared by deriveContext (from live map layers) and chatStore's
// pick_dataset fold (from the tool result's own `layers`), which must agree
// on this format or the agent's own picks get echoed back as "new".
export function datasetContextKey(
  datasetId: number,
  isMultiLayer: boolean,
  activeLayerNames: string[]
): string {
  const activeLayers = isMultiLayer ? activeLayerNames : [];
  return `${datasetId}:${[...activeLayers].sort().join(",")}`;
}

// A dataset layer counts as "active" once it's on the map, visible and not
// faded out, so the legend's opacity slider at 0% hides a layer from the
// chat as well as the map. Shared by deriveContext (live map layers) and
// chatStore's pick_dataset fold, which must agree on this predicate.
export const isLayerActive = (l: Pick<Layer, "visible" | "opacity">) =>
  l.visible && (l.opacity ?? 1) !== 0;

export interface DerivedContext {
  // Full payload for every slot currently present (before deduplication).
  uiContext: UiContext;
  // Identity keys for diffing against the last sent context.
  keys: ContextKeys;
  // Full active context for the user-message chip.
  snapshot: MessageContext;
}

const isContextExcluded = (
  layer: Layer,
  excludedLayerIds: ReadonlySet<string>
): boolean => excludedLayerIds.has(layer.id);

const visibleAreaLayers = (
  layers: Layer[],
  excludedLayerIds: ReadonlySet<string>
): Layer[] =>
  layers.filter(
    (l) =>
      l.visible && isAreaLayer(l) && !isContextExcluded(l, excludedLayerIds)
  );

// The active dataset layers (carry datasetId, not a context sub-layer) — a
// dataset can have more than one independently-toggled layer (e.g. LGMS's
// agriculture/lulucf), so this is every match, not just the first.
const datasetLayers = (
  layers: Layer[],
  excludedLayerIds: ReadonlySet<string>
): Layer[] =>
  layers.filter(
    (l) =>
      typeof l.datasetId === "number" &&
      !l.parentLayerId &&
      !isContextExcluded(l, excludedLayerIds)
  );

const areaName = (l: Layer): string =>
  l.aoiSelection?.name ?? l.selectionName ?? l.name;

// Build `ui_context.aoi_selected` from the first visible area layer.
//
// AI- and global-picked layers carry a full `aoiSelection`, so the AOI is read
// directly from it. Manually-selected areas (admin-boundary clicks, custom
// draw/upload) carry only `featureRefs`; their AOI metadata is reconstructed
// from the geojson registry. The reconstruction reproduces the previous
// `aoiData` payload exactly: `source` is lower-cased and `gadm_id` mirrors
// `src_id` for GADM clicks, matching the legacy `idField` behaviour.
function buildAoiSelected(
  layers: Layer[],
  registry: GeoJsonEntry[],
  excludedLayerIds: ReadonlySet<string>
): UiContext["aoi_selected"] | undefined {
  const layer = layers.find(
    (l) =>
      l.visible && isAreaLayer(l) && !isContextExcluded(l, excludedLayerIds)
  );
  if (!layer) return undefined;

  const fromSelection = layer.aoiSelection?.aois?.[0];
  if (fromSelection) {
    return {
      aoi: {
        name: fromSelection.name,
        // Lets the backend tell a replayed map pick from an agent selection.
        display_name: fromSelection.display_name,
        gadm_id: undefined,
        src_id: fromSelection.src_id,
        subtype: fromSelection.subtype,
        source: fromSelection.source,
      },
      aoi_name: layer.aoiSelection?.name ?? fromSelection.name,
      subtype: fromSelection.subtype,
    };
  }

  // Manual area: reconstruct from the registry entry of the first feature ref.
  const ref = layer.featureRefs?.[0];
  if (!ref) return undefined;
  const entry = findRegistryEntry(registry, ref);
  if (!entry) return undefined;

  const isGadm = entry.ref.source === "GADM";
  return {
    aoi: {
      name: layer.name,
      gadm_id: isGadm ? entry.srcId : undefined,
      src_id: entry.srcId,
      subtype: entry.subtype,
      source: entry.ref.source.toLowerCase(),
    },
    aoi_name: layer.name,
    subtype: entry.subtype,
  };
}

// Derive the full context (payload + diff keys + chip snapshot) from the
// current map layers, geojson registry and selected date range.
export function deriveContext(
  layers: Layer[],
  registry: GeoJsonEntry[],
  dateRange: { start: Date; end: Date } | null,
  excludedLayerIds: ReadonlySet<string> = new Set()
): DerivedContext {
  const uiContext: UiContext = {};
  const keys = emptyContextKeys();

  const aoiSelected = buildAoiSelected(layers, registry, excludedLayerIds);
  if (aoiSelected) {
    uiContext.aoi_selected = aoiSelected;
    keys.aoi = aoiContextKey(aoiSelected.aoi_name, aoiSelected.aoi);
  }

  const ds = datasetLayers(layers, excludedLayerIds);
  const primaryDatasetId = ds[0]?.datasetId;
  if (typeof primaryDatasetId === "number") {
    const info = DATASET_BY_ID[primaryDatasetId];
    if (info) {
      const primaryDatasetLayers = ds.filter(
        (l) => l.datasetId === primaryDatasetId
      );
      // Only name a selected_layer for a genuinely multi-layer dataset —
      // gated on what the dataset *declares*, not how many are currently
      // active, so switching down to one visible sublayer still names it
      // instead of going silent.
      const isMultiLayer = (info.layers ?? []).length > 1;
      const activeLayerNames = primaryDatasetLayers
        .filter(isLayerActive)
        .map((l) => l.name);
      // buildDatasetLayers puts only one of a multi-layer dataset's layers on
      // the map at a time, so at most one is active — the same selected_layer
      // pick_dataset sets.
      const selectedLayer = isMultiLayer ? activeLayerNames[0] : undefined;
      uiContext.dataset_selected = {
        dataset: selectedLayer
          ? { ...info, selected_layer: selectedLayer }
          : info,
      };
      keys.dataset = datasetContextKey(
        primaryDatasetId,
        isMultiLayer,
        activeLayerNames
      );
    }
  }

  if (dateRange) {
    const start_date = format(dateRange.start, "yyyy-MM-dd");
    const end_date = format(dateRange.end, "yyyy-MM-dd");
    uiContext.daterange_selected = { start_date, end_date };
    keys.daterange = `${start_date}|${end_date}`;
  }

  const snapshot: MessageContext = {};
  const areas = visibleAreaLayers(layers, excludedLayerIds).map(areaName);
  if (areas.length > 0) snapshot.areas = areas;
  const datasets = layers
    .filter(
      (l) =>
        typeof l.datasetId === "number" &&
        !l.parentLayerId &&
        !isContextExcluded(l, excludedLayerIds) &&
        l.visible &&
        (l.opacity ?? 1) !== 0
    )
    .map((l) => l.name);
  if (datasets.length > 0) snapshot.datasets = datasets;
  if (uiContext.daterange_selected) {
    snapshot.daterange = uiContext.daterange_selected;
  }

  return { uiContext, keys, snapshot };
}

// Reduce a full context to just the slots that differ from `last`, so we only
// re-announce a slot to the backend when it actually changes. A slot the map
// no longer has, but that was sent (or may be held, UNKNOWN_CONTEXT_KEY), is
// sent as null so the backend clears it.
export function diffUiContext(
  full: UiContext,
  keys: ContextKeys,
  last: ContextKeys
) {
  // `deriveContext` sets a key exactly when it sets its slot, so a changed
  // key with no slot means the slot went away.
  const ui: UiContext = {};
  if (keys.aoi !== last.aoi) ui.aoi_selected = full.aoi_selected ?? null;
  if (keys.dataset !== last.dataset) {
    ui.dataset_selected = full.dataset_selected ?? null;
  }
  if (keys.daterange !== last.daterange) {
    ui.daterange_selected = full.daterange_selected ?? null;
  }
  return ui;
}

/**
 * The chips of a replayed user message, from what the backend stored with
 * that message: the area and the dates it carried. Not from the map, which
 * a replay no longer changes. The human line carries no dataset.
 */
export function humanLineContext(
  streamMessage: Pick<
    StreamMessage,
    "aoi" | "aoi_selection" | "start_date" | "end_date"
  >
): MessageContext {
  const context: MessageContext = {};
  const selection = streamMessage.aoi_selection;
  const single = streamMessage.aoi as AOI | undefined;
  const aois = selection?.aois ?? (single?.name ? [single] : []);
  // The same label the live pick shows, `display_name` rule included.
  const area =
    selection || aois.length > 0 ? selectionLabel(selection, aois) : undefined;
  if (area) context.areas = [area];
  if (streamMessage.start_date && streamMessage.end_date) {
    context.daterange = {
      start_date: streamMessage.start_date,
      end_date: streamMessage.end_date,
    };
  }
  return context;
}
