import { planetMonthMosaic } from "@/src/features/imagery";
import { imageryLayerId, imageryLayerTitle } from "@/app/utils/imagery";
import useMapStore from "./mapStore";
import { promoteImageryLayer } from "./chat-tools/imageryLayers";

/**
 * The legend's month Edit: show the Planet mosaic of `month` (YYYY-MM) for
 * the area of the Planet capture `sourceId`, as the live capture. The layer
 * is the one the agent's show_planet_imagery makes for that area and month
 * (target date the month's first day): the source's bounds, zoom range,
 * areas and attribution, with the month's tiles, id and dates. So every
 * reader of an agent-made Planet capture (thumbnail, info dialog, zoom hint,
 * attribution, view_context) reads this one the same way.
 *
 * The id is the backend's `planet:YYYY-MM`, with no area: a month that is
 * already a capture is upserted and re-shown, and one that another area's
 * capture shows is replaced by this area's, as show_planet_imagery does.
 */
export function showPlanetMonth(sourceId: string, month: string): void {
  const { layers, addLayer } = useMapStore.getState();
  const source = layers.find((l) => l.id === sourceId);
  if (!source?.imagery || !source.tileUrl) {
    throw new Error(`No Planet capture to edit: ${sourceId}`);
  }
  const { tileUrl, mosaicId, startDate, endDate } = planetMonthMosaic(
    source.tileUrl,
    month
  );
  const id = imageryLayerId(mosaicId);

  addLayer({
    id,
    name: imageryLayerTitle(startDate),
    type: "raster",
    visible: true,
    opacity: layers.find((l) => l.id === id)?.opacity,
    tileUrl,
    minzoom: source.minzoom,
    maxzoom: source.maxzoom,
    bounds: source.bounds,
    attribution: source.attribution,
    startDate,
    endDate,
    imagery: {
      ...source.imagery,
      mosaicId,
      targetDate: startDate,
      startDate,
      endDate,
    },
  });
  promoteImageryLayer(id);
}
