import useMapStore from "../mapStore";
import type { Layer } from "../layerManagerSlice";
import {
  imageryAttribution,
  imageryLayerId,
  imageryLayerTitle,
  isImageryLayerId,
  type LayerImagery,
} from "@/app/utils/imagery";

/**
 * Make an imagery capture the live one, the capture on the map: show it and
 * hide the other captures (they stay in the legend's captures list, to pick
 * again). The legend's chips and Edit follow the live capture. The legend's
 * capture picker calls this; it keeps the list's order.
 *
 * Only one capture shows at a time: a tiler capture (Planet) draws above
 * every client-rendered one, so a second visible capture could be hidden
 * under it.
 */
export function selectImageryCapture(id: string): void {
  // One write, so subscribers never see two captures visible.
  useMapStore.setState((state) => ({
    layers: state.layers.map((l) =>
      isImageryLayerId(l.id) && l.visible !== (l.id === id)
        ? { ...l, visible: l.id === id }
        : l
    ),
  }));
}

/**
 * Make a new (or re-shown) capture the live one and move it to the top of
 * the imagery group, so the captures list stays newest first. Shared by
 * every way a capture is added: the agent's show_imagery /
 * show_planet_imagery, and the legend's Edit.
 *
 * addLayer appends, which would leave the new capture under earlier ones.
 * The imagery group itself stays below dataset rasters (see
 * DynamicTileLayers and Map.tsx).
 */
export function promoteImageryLayer(id: string): void {
  selectImageryCapture(id);

  const { layers, reorderLayers } = useMapStore.getState();
  const nonImageryIds = layers
    .filter((l) => !isImageryLayerId(l.id))
    .map((l) => l.id);
  const olderImageryIds = layers
    .filter((l) => isImageryLayerId(l.id) && l.id !== id)
    .map((l) => l.id);
  reorderLayers([...nonImageryIds, id, ...olderImageryIds]);
}

/**
 * Add or re-show a tiler capture (the agent's show_imagery /
 * show_planet_imagery, and the legend's Planet month Edit) as the live
 * capture. A re-show keeps the user's opacity, as showSentinel2Capture does.
 */
export function showTilerCapture(
  capture: Pick<Layer, "tileUrl" | "minzoom" | "maxzoom" | "bounds"> & {
    imagery: LayerImagery;
  }
): void {
  const { imagery } = capture;
  const id = imageryLayerId(imagery.mosaicId);
  const { layers, addLayer } = useMapStore.getState();

  addLayer({
    id,
    name: imageryLayerTitle(imagery.targetDate),
    type: "raster",
    visible: true,
    opacity: layers.find((l) => l.id === id)?.opacity,
    tileUrl: capture.tileUrl,
    minzoom: capture.minzoom,
    maxzoom: capture.maxzoom,
    bounds: capture.bounds,
    attribution: imageryAttribution(imagery.provider),
    startDate: imagery.startDate,
    endDate: imagery.endDate,
    imagery,
  });

  // Newest capture wins: earlier captures are hidden (not removed) and the
  // new one moves to the top of the imagery group.
  promoteImageryLayer(id);
}

/**
 * Remove one capture, from the legend's captures list. When it was the
 * capture on the map, the newest remaining capture takes its place, so the
 * legend keeps a live capture (the list is newest first, see
 * promoteImageryLayer).
 */
export function removeImageryCapture(id: string): void {
  const { layers, removeLayer } = useMapStore.getState();
  const wasShown = layers.find((l) => l.id === id)?.visible ?? false;
  removeLayer(id);
  if (!wasShown) return;
  const newest = useMapStore
    .getState()
    .layers.find((l) => isImageryLayerId(l.id));
  if (newest) selectImageryCapture(newest.id);
}
