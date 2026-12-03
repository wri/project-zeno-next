import { SCENE_LIMITS, type CaptureStatus } from "./scenes";

/** User-facing text per capture status: the chat card caption, the map overlay label, and the legend and Edit popover panels. */
export const CAPTURE_STATUS_COPY: Record<
  Exclude<CaptureStatus, "ok">,
  { card: string; map: string; panel: string }
> = {
  searching: {
    card: "Searching scenes…",
    map: "Searching Sentinel-2 scenes…",
    panel: "Searching Sentinel-2 scenes…",
  },
  no_scenes: {
    card: "No scenes found",
    map: "No imagery: no scenes match the date, window and cloud limit",
    panel:
      "No Sentinel-2 scenes match. Try a wider window or a higher cloud limit.",
  },
  too_large: {
    card: "Area too large",
    map: "No imagery: this area is too large",
    panel: `This area is too large for satellite imagery (over ${SCENE_LIMITS.maxAreaKm2.toLocaleString("en")} km²). Pick a smaller area.`,
  },
  error: {
    card: "Search failed",
    map: "No imagery: the scene search failed",
    panel: "Couldn't search for Sentinel-2 scenes.",
  },
};
