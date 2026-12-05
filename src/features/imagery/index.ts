/**
 * Public API of the `imagery` feature (FSD slice): Sentinel-2 imagery
 * searched and rendered in the browser, with no tiler and no server mosaic.
 *
 * - model: the request (and its recipe token, shared with the backend), scene
 *   selection and limits.
 * - api: the earth-search scene search.
 * - ui: the deck.gl map layers (lazy), the scene thumbnail, the
 *   no-imagery placeholder, the legend's Edit popover, and the focus
 *   editor's filters and scene strip.
 *
 * Consumers import ONLY from this barrel. It never imports deck.gl
 * statically: `Sentinel2Layers` is a lazy component.
 */
import { lazy } from "react";

export {
  DEFAULT_MAX_CLOUD_COVER,
  DEFAULT_MAX_ITEMS,
  DEFAULT_SORT,
  DEFAULT_WINDOW_DAYS,
  FIRST_SCENE_DATE,
  SORT_LABELS,
  decodeRecipe,
  defaultRequest,
  encodeRecipe,
  normalizeRequest,
  searchRange,
  type AoiRef,
  type Sentinel2Request,
} from "./model/request";
export {
  SCENE_LIMITS,
  type CaptureStatus,
  type Scene,
  type SceneSummary,
} from "./model/scenes";
export { CAPTURE_STATUS_COPY } from "./model/status-copy";
export { toFeatureCollection } from "./lib/search";
export {
  droppedByLimits,
  failedSearch,
  findScenes,
  type SceneSearchResult,
} from "./api/find-scenes";
export type {
  Sentinel2LayerCapture,
  Sentinel2LayersProps,
} from "./ui/Sentinel2Layers";
export { ImageryAnchor } from "./ui/ImageryAnchor";
export { ImageryPlaceholder } from "./ui/ImageryPlaceholder";
export { FocusFilters } from "./ui/focus/FocusFilters";
export { SceneStrip, type SceneStripResult } from "./ui/focus/SceneStrip";
export { cloudWeather, formatSceneDate } from "./ui/focus/cloudCover";
export { ImageryFilterPopover } from "./ui/ImageryFilterPopover";
export { SceneThumbnail } from "./ui/SceneThumbnail";
export {
  useSentinel2Scenes,
  type AoiGeometryLoader,
} from "./ui/useSentinel2Scenes";

/** The deck.gl imagery layers; must render inside react-map-gl's `<Map>`. */
export const Sentinel2Layers = lazy(() => import("./ui/Sentinel2Layers"));

/**
 * The URL feature flag (`?ff=imagery-focus`) for user edits of the imagery:
 * the focus editor, the legend's quick fixes and "Show satellite imagery" in
 * the area menu. Without it, the map shows the agent's imagery as it is.
 */
export const IMAGERY_FOCUS_FLAG = "imagery-focus";
