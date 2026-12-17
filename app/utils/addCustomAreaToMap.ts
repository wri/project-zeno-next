import type { Feature, MultiPolygon } from "geojson";

import type { CustomArea } from "@/app/schemas/api/custom_areas/get";
import { customAreaRef } from "@/app/store/layerManagerSlice";
import useMapStore from "@/app/store/mapStore";
import { publishAnalysisSelection } from "@/app/utils/referenceArea";
import { customAreaToFeature } from "@/src/entities/custom-area";

const CUSTOM_AREA_SUBTYPE = "custom-area";

type CustomAreaParts = Pick<CustomArea, "id" | "name" | "geometries">;

/**
 * Shows a custom area as a visible layer keyed by its id, as the Areas panel
 * keys saved areas. Every part is merged into one MultiPolygon feature, so
 * the outline, the selection box and the bounds cover all of them, however
 * the area reached the map (just saved, or toggled on from My areas).
 *
 * Returns the feature, for the caller to fly to.
 */
export function showCustomArea(area: CustomAreaParts): Feature<MultiPolygon> {
  const { addToRegistry, addLayer } = useMapStore.getState();
  const feature = customAreaToFeature(area);
  const featureRef = customAreaRef(area);

  addToRegistry({
    ref: featureRef,
    data: feature,
    srcId: area.id,
    subtype: CUSTOM_AREA_SUBTYPE,
  });
  // The visible layer IS the scope — no separate context item.
  addLayer({
    id: area.id,
    name: area.name,
    type: "geojson",
    visible: true,
    featureRefs: [featureRef],
  });
  return feature;
}

/**
 * Puts a just-created custom area (drawn or uploaded) on the map the way a
 * boundary click does: shown (see `showCustomArea`), flown to, and published
 * as the analysis selection that both nudges consume — so the chat offers
 * View Analysis / Create Dashboard for it.
 *
 * Unlike a reference area, it doesn't replace the areas already on the map.
 */
export function addCustomAreaToMap(area: CustomAreaParts): void {
  const feature = showCustomArea(area);
  publishAnalysisSelection({
    name: area.name,
    source: customAreaRef(area).source,
    srcId: area.id,
    subtype: CUSTOM_AREA_SUBTYPE,
  });
  useMapStore.getState().flyToGeoJson(feature);
}
