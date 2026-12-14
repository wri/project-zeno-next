import type { Message } from "@/src/shared/lib/i18n";
import { SCENE_LIMITS, type CaptureStatus } from "./scenes";

/** User-facing text per capture status: the chat card caption, the map overlay label, and the legend and Edit popover panels. */
export const CAPTURE_STATUS_COPY: Record<
  Exclude<CaptureStatus, "ok">,
  { card: Message; map: Message; panel: Message }
> = {
  searching: {
    card: { key: "imagery.status.searching.card" },
    map: { key: "imagery.status.searching.panel" },
    panel: { key: "imagery.status.searching.panel" },
  },
  no_scenes: {
    card: { key: "imagery.status.noScenes.card" },
    map: { key: "imagery.status.noScenes.map" },
    panel: { key: "imagery.status.noScenes.panel" },
  },
  too_large: {
    card: { key: "imagery.status.tooLarge.card" },
    map: { key: "imagery.status.tooLarge.map" },
    panel: {
      key: "imagery.status.tooLarge.panel",
      values: { km2: SCENE_LIMITS.maxAreaKm2 },
    },
  },
  error: {
    card: { key: "imagery.status.error.card" },
    map: { key: "imagery.status.error.map" },
    panel: { key: "imagery.status.error.panel" },
  },
};
