import { useEffect, useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";

/**
 * A map's zoom, or undefined until the map exists. Updates on `zoomend`
 * rather than `zoom` so consumers re-render once per gesture, not on every
 * animation frame.
 */
export function useMapZoom(
  mapRef: MapRef | null | undefined
): number | undefined {
  const [zoom, setZoom] = useState<number>();

  useEffect(() => {
    if (!mapRef) return;
    const map = mapRef.getMap();
    const update = () => setZoom(map.getZoom());
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [mapRef]);

  return zoom;
}
