/**
 * Public API of the `custom-area` entity (FSD slice).
 *
 * A user-owned area (drawn or uploaded). Reads the upload rules the backend
 * publishes and checks files against them, for every upload entry point (map
 * areas panel, new-dashboard screen). Consumers import ONLY from this barrel.
 */
export { MAX_AREA_KM2 } from "./model/upload-limits";
export type { UploadRequirements } from "./model/upload-requirements";
export {
  UPLOAD_REQUIREMENTS_QUERY_KEY,
  useUploadRequirements,
} from "./api/use-upload-requirements";
export { validateAreaFile } from "./lib/validate-area-file";
export { customAreaToFeature } from "./lib/custom-area-feature";
export { fetchCustomArea } from "./api/fetch-custom-area";
export {
  AreaUploadError,
  uploadCustomAreasFile,
} from "./api/upload-custom-areas";
