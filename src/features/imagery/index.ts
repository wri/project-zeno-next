/**
 * Public API of the `imagery` feature (FSD slice): Sentinel-2 imagery
 * searched and rendered in the browser, with no tiler and no server mosaic,
 * and the months of Planet's tiled monthly mosaic for the legend's Edit.
 *
 * - model: the request (and its recipe token, shared with the backend), scene
 *   selection and limits, and Planet's published months.
 * - api: the earth-search scene search and the Planet status check.
 * - ui: the deck.gl map layers (lazy), the scene thumbnail, the
 *   no-imagery placeholder, the zoom-in pill, the map's status label and
 *   the legend's Edit popovers.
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
export {
  CAPTURE_STATUS_COPY,
  EDIT_ADDS_CAPTURE_NOTE,
} from "./model/status-copy";
export { toFeatureCollection } from "./lib/search";
export {
  droppedByLimits,
  failedSearch,
  findScenes,
  type SceneSearchResult,
} from "./api/find-scenes";
export { planetMonthMosaic } from "./model/planet";
export type {
  Sentinel2LayerCapture,
  Sentinel2LayersProps,
} from "./ui/Sentinel2Layers";
export { ImageryAnchor } from "./ui/ImageryAnchor";
export { ImageryZoomPill } from "./ui/ImageryZoomPill";
export { ImageryStatusLabel } from "./ui/ImageryStatusLabel";
export { ImageryPlaceholder } from "./ui/ImageryPlaceholder";
export { ImageryFilterPopover } from "./ui/ImageryFilterPopover";
export { PlanetMonthPopover } from "./ui/PlanetMonthPopover";
export { SceneThumbnail } from "./ui/SceneThumbnail";
export {
  useSentinel2Scenes,
  type AoiGeometryLoader,
} from "./ui/useSentinel2Scenes";

/** The deck.gl imagery layers; must render inside react-map-gl's `<Map>`. */
export const Sentinel2Layers = lazy(() => import("./ui/Sentinel2Layers"));
