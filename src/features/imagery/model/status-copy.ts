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
    panel: `This area spreads over more than ${SCENE_LIMITS.maxAreaKm2.toLocaleString("en")} km², which is too large for satellite imagery. Pick a smaller area.`,
  },
  error: {
    card: "Search failed",
    map: "No imagery: the scene search failed",
    panel: "Couldn't search for Sentinel-2 scenes.",
  },
};

/** The Edit popovers' note: Edit adds a capture and keeps the current one. */
export const EDIT_ADDS_CAPTURE_NOTE =
  "Adds a new capture. The current one stays in the list.";
