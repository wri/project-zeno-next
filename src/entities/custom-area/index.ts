/**
 * Public API of the `custom-area` entity (FSD slice).
 *
 * A user-owned area (drawn or uploaded). Holds the upload rules shared by
 * every upload entry point (map areas panel, new-dashboard screen) so they
 * cannot drift apart. Consumers import ONLY from this barrel.
 */
export {
  MAX_AREA_KM2,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
  UPLOAD_FILE_TYPES,
} from "./model/upload-limits";
export { validateAreaFile } from "./lib/validate-area-file";
export { customAreaToFeature } from "./lib/custom-area-feature";
export { fetchCustomArea } from "./api/fetch-custom-area";
export {
  AreaUploadError,
  uploadCustomAreasFile,
} from "./api/upload-custom-areas";
