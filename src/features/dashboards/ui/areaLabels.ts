import { subtypeLabel } from "@/src/entities/aoi";
import type { MessageKey } from "@/src/shared/lib/i18n";

import type { AreaPickerSectionId } from "../model/dashboard-area";

/** The new-dashboard screen's category pills, in words. */
export const CATEGORY_KEYS: Record<AreaPickerSectionId | "all", MessageKey> = {
  all: "dashboards.picker.category.all",
  gadm: "dashboards.picker.category.gadm",
  kba: "dashboards.picker.category.kba",
  wdpa: "dashboards.picker.category.wdpa",
  landmark: "dashboards.picker.category.landmark",
  custom: "dashboards.picker.category.custom",
};

/** The subtypes the backend sends for reference areas, in words. */
const SUBTYPE_KEYS: Record<string, MessageKey> = {
  country: "dashboards.picker.subtype.country",
  state: "dashboards.picker.subtype.state",
  "state-province": "dashboards.picker.subtype.stateProvince",
  district: "dashboards.picker.subtype.district",
  "district-county": "dashboards.picker.subtype.districtCounty",
  municipality: "dashboards.picker.subtype.municipality",
  locality: "dashboards.picker.subtype.locality",
  ward: "dashboards.picker.subtype.ward",
  "key-biodiversity-area": "dashboards.picker.subtype.kba",
  "protected-area": "dashboards.picker.subtype.protectedArea",
  "indigenous-and-community-land": "dashboards.picker.subtype.indigenousLand",
};

/**
 * A row's subtype line: the catalog's words for a known subtype, else the
 * backend's own spelled out (`ward_level` → "Ward level").
 */
export function subtypeText(
  subtype: string,
  t: (key: MessageKey) => string
): string {
  const key = SUBTYPE_KEYS[subtype];
  return key ? t(key) : subtypeLabel(subtype);
}
