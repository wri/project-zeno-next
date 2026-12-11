import { apiFetch } from "@/src/shared/api/api-client";
import {
  CustomAreaSchema,
  type CustomArea,
} from "@/app/schemas/api/custom_areas/get";

/**
 * Reads one of the user's custom areas, geometry included. The upload
 * response carries only ids and names, so an uploaded area is fetched before
 * it is drawn.
 */
export async function fetchCustomArea(areaId: string): Promise<CustomArea> {
  const res = await apiFetch(`/api/custom_areas/${areaId}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch custom area ${areaId}: ${res.status}`);
  }
  return CustomAreaSchema.parse(await res.json());
}
