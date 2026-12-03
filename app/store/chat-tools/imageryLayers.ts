import useMapStore from "../mapStore";
import { isImageryLayerId } from "@/app/utils/imagery";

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
