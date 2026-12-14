import type { AOI } from "@/src/entities/aoi";
import { areaSourceLabel } from "@/app/utils/areaSourceLabel";
import { englishT, type MessageKey } from "@/src/shared/lib/i18n";

import type { AoiSearchResult } from "../model/aoi-search";

/**
 * The subtypes the backend sends for reference areas, in words. A GADM
 * subtype is the same for every country, so this can't say what a country
 * calls the level ("Province", "Department").
 */
export const AREA_SUBTYPE_KEYS: Record<string, MessageKey> = {
  country: "area.subtype.country",
  state: "area.subtype.state",
  "state-province": "area.subtype.stateProvince",
  district: "area.subtype.district",
  "district-county": "area.subtype.districtCounty",
  municipality: "area.subtype.municipality",
  locality: "area.subtype.locality",
  ward: "area.subtype.ward",
  "key-biodiversity-area": "area.subtype.kba",
  "protected-area": "area.subtype.protectedArea",
  "indigenous-and-community-land": "area.subtype.indigenousLand",
};

/** A backend subtype in words: `state-province` → "State province". */
export function subtypeLabel(subtype: string): string {
  const words = subtype.replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

function gadmLevelLabel(subtype: string): string {
  const key = AREA_SUBTYPE_KEYS[subtype];
  return key ? englishT(key) : subtypeLabel(subtype) || "Area";
}

/** A GADM id starts with its country's ISO3 code: `BRA.14_1`, or `BRA`. */
export function gadmCountryCode(srcId: string): string | undefined {
  return srcId.split(".")[0] || undefined;
}

/**
 * The meta line under a search hit's name. A GADM hit adds its country's
 * ISO code, read from the id's first segment (`BRA.14_1` → BRA), so the 30
 * places called "Santa Cruz" can be told apart. Other sources say which set
 * the place belongs to.
 */
export function placeMeta(hit: AoiSearchResult): string {
  if (hit.source !== "gadm") return areaSourceLabel(hit.source);
  const level = gadmLevelLabel(hit.subtype);
  if (hit.subtype === "country") return level;
  const iso = gadmCountryCode(hit.src_id);
  return iso ? `${level} · ${iso}` : level;
}

/** A search hit as the app's AOI (registry, layers, thumbnails, context). */
export function placeToAoi(hit: AoiSearchResult): AOI {
  return {
    name: hit.name,
    src_id: hit.src_id,
    source: hit.source,
    subtype: hit.subtype,
    ...(hit.bbox ? { bbox: hit.bbox } : {}),
  };
}
