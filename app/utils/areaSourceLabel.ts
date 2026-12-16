import { englishT, type MessageKey } from "@/src/shared/lib/i18n";

/** What kind of area a source identifies, as the meta line under an area's name. */
const AREA_SOURCE_KEYS: Record<string, MessageKey> = {
  gadm: "area.source.gadm",
  kba: "area.source.kba",
  wdpa: "area.source.wdpa",
  landmark: "area.source.landmark",
  oil_palm: "area.source.oilPalm",
  rspo_oil_palm: "area.source.rspoOilPalm",
  logging: "area.source.logging",
  mining: "area.source.mining",
  wood_fiber: "area.source.woodFiber",
  custom: "area.source.custom",
};

/**
 * The catalog key for an area's source ("gadm" → "Administrative area").
 * Sources arrive in either case ("GADM", "gadm"); undefined for one with no
 * words of its own.
 */
export function areaSourceKey(
  source: string | null | undefined
): MessageKey | undefined {
  const key = source?.trim().toLowerCase();
  return key ? AREA_SOURCE_KEYS[key] : undefined;
}

/**
 * An area's source in English words, for the meta line on area cards: an
 * unknown source is shown capitalised, and no source at all reads "Area".
 * The chat `AreaCard` keeps its own wording until it moves onto `EntityCard`.
 */
export function areaSourceLabel(source: string | null | undefined): string {
  const key = areaSourceKey(source);
  if (key) return englishT(key);
  const name = source?.trim().toLowerCase();
  if (!name) return "Area";
  return name.charAt(0).toUpperCase() + name.slice(1);
}
