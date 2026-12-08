import { addCustomAreaToMap } from "@/app/utils/addCustomAreaToMap";
import { fetchCustomArea } from "@/src/entities/custom-area";
import type { UploadedAreas } from "@/src/features/area-upload";

/**
 * Shows the result of an upload on the map. One area is fetched (the upload
 * response has no geometry) and drawn as a just-saved area: visible, flown
 * to and so in chat scope. Several are only listed under My areas, which the
 * upload has already refreshed.
 *
 * Resolves true when the area was drawn, false when the areas are left in
 * the list for the user, including when the one area could not be fetched.
 */
export async function addUploadedAreasToMap(
  areas: UploadedAreas
): Promise<boolean> {
  if (areas.length !== 1) return false;
  try {
    addCustomAreaToMap(await fetchCustomArea(areas[0].id));
    return true;
  } catch (err) {
    console.error("Failed to show the uploaded area:", err);
    return false;
  }
}
