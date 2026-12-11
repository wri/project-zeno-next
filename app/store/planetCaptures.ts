import { planetMonthMosaic } from "@/src/features/imagery";
import useMapStore from "./mapStore";
import { showTilerCapture } from "./chat-tools/imageryLayers";

/**
 * The legend's month Edit: show the Planet mosaic of `month` (YYYY-MM) for
 * the area of the Planet capture `sourceId`, as the live capture. It is the
 * capture the agent's show_planet_imagery makes for that area and month
 * (target date the month's first day), so every reader of an agent-made
 * Planet capture reads it the same way.
 *
 * The id is the backend's `planet:YYYY-MM`, with no area: a month that is
 * already a capture is upserted and re-shown, and one that another area's
 * capture shows is replaced by this area's, as show_planet_imagery does.
 */
export function showPlanetMonth(sourceId: string, month: string): void {
  const source = useMapStore.getState().layers.find((l) => l.id === sourceId);
  if (!source?.imagery || !source.tileUrl) {
    throw new Error(`No Planet capture to edit: ${sourceId}`);
  }
  const { tileUrl, mosaicId, startDate, endDate } = planetMonthMosaic(
    source.tileUrl,
    month
  );

  showTilerCapture({
    tileUrl,
    minzoom: source.minzoom,
    maxzoom: source.maxzoom,
    bounds: source.bounds,
    imagery: {
      ...source.imagery,
      mosaicId,
      targetDate: startDate,
      startDate,
      endDate,
    },
  });
}
