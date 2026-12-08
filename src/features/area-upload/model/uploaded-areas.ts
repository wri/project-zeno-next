import type { UploadCustomAreasResponse } from "@/app/schemas/api/custom_areas/upload";

/**
 * The areas a successful upload created, one per feature or row, whatever
 * the file's format. The response carries only ids and names: fetch an area
 * for its geometry.
 */
export type UploadedAreas = UploadCustomAreasResponse["areas"];
