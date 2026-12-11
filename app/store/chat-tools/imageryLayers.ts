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

/** What "Remove all imagery" took off the map, for its Undo. */
export interface RemovedImagery {
  /**
   * The capture layers in their order, as they were: which one showed, their
   * opacity, and a client capture's scenes, so the map redraws them at once.
   */
  layers: Layer[];
  /** Where the imagery group sat in the layer order. */
  index: number;
}

/** Remove every imagery capture, keeping what restoreImagery needs. */
export function removeAllImagery(): RemovedImagery {
  const { layers, removeLayer } = useMapStore.getState();
  const removed = {
    layers: layers.filter((l) => isImageryLayerId(l.id)),
    index: layers.findIndex((l) => isImageryLayerId(l.id)),
  };
  removed.layers.forEach((l) => removeLayer(l.id));
  return removed;
}

/** Set the opacity of every imagery capture, as the group's slider does. */
export function setImageryOpacity(opacity: number): void {
  const { layers, setLayerOpacity } = useMapStore.getState();
  layers
    .filter((l) => isImageryLayerId(l.id))
    .forEach((l) => setLayerOpacity(l.id, opacity));
}

/**
 * Undo removeAllImagery: the captures go back where the group was, in the
 * same order, with the same one on the map. The captures form one block in
 * the layer order (promoteImageryLayer, the legend's reorder), so putting the
 * block back restores their place among the other layers too.
 *
 * A capture added since stays the newest and on the map: the restored ones go
 * under it, hidden, as only one capture shows at a time. A layer with the
 * same id added since is kept rather than the older copy.
 */
export function restoreImagery({
  layers: removed,
  index,
}: RemovedImagery): void {
  useMapStore.setState((state) => {
    const back = removed.filter(
      (r) => !state.layers.some((l) => l.id === r.id)
    );
    const lastNewer = state.layers.findLastIndex((l) => isImageryLayerId(l.id));
    const restored =
      lastNewer === -1 ? back : back.map((l) => ({ ...l, visible: false }));
    // toSpliced clamps an index past the end, so a shorter list is fine.
    return {
      layers: state.layers.toSpliced(
        lastNewer === -1 ? index : lastNewer + 1,
        0,
        ...restored
      ),
    };
  });
}
