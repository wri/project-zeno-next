import type { Layer } from "@/app/store/layerManagerSlice";
import useMapStore from "@/app/store/mapStore";
import { showCustomArea } from "@/app/utils/addCustomAreaToMap";
import {
  addPlaceToMap,
  findPlaceLayer,
  removePlaceFromMap,
} from "@/app/utils/addPlaceToMap";
import { fetchCustomArea } from "@/src/entities/custom-area";
import { userAoiToAoi, type UserAoi } from "@/src/entities/user-aoi";

/*
 * A user AOI goes on the map as the kind of area it is. A saved source
 * area behaves as a searched place: it replaces the reference area and
 * becomes the analysis selection. An owned custom area stacks beside the
 * others, keyed by its id, drawn exactly as straight after saving it.
 * Geometry is fetched on demand for both.
 */

const isOwned = (userAoi: UserAoi) => userAoi.relationship === "owner";

/** Put a user AOI on the map and fly to it. */
export async function addUserAoiToMap(userAoi: UserAoi): Promise<void> {
  if (!isOwned(userAoi)) {
    await addPlaceToMap(userAoiToAoi(userAoi));
    return;
  }
  // The custom area itself, not /api/geometry: that returns the parts as a
  // bare GeometryCollection, which would draw unlike a just-saved area.
  const area = await fetchCustomArea(userAoi.src_id);
  const feature = showCustomArea({ ...area, name: userAoi.name });
  useMapStore.getState().flyToGeoJsonWithRetry(feature);
}

/** Find the map layer showing a user AOI, if it's on the map. */
export function findUserAoiLayer(
  layers: Layer[],
  userAoi: UserAoi
): Layer | undefined {
  if (isOwned(userAoi)) return layers.find((l) => l.id === userAoi.src_id);
  return findPlaceLayer(layers, userAoiToAoi(userAoi));
}

/**
 * Take a user AOI's layer off the map, and clear the analysis selection if
 * it's that area.
 */
export function removeUserAoiFromMap(layer: Layer, userAoi: UserAoi): void {
  removePlaceFromMap(layer.id, userAoiToAoi(userAoi));
}
