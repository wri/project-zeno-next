import type { MultiPolygon, Polygon } from "geojson";
import {
  BATCH_UPLOAD_MAX_FILE_SIZE,
  BATCH_UPLOAD_MAX_FILE_SIZE_MB,
  isBatchUploadFile,
  MAX_AREA_KM2,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
  UPLOAD_FILE_TYPES,
} from "../model/upload-limits";
import { calculateAreaKm2 } from "@/app/utils/calculateAreaKm2";
import { formatAreaWithUnits } from "@/app/utils/formatArea";
import type { MessageKey } from "@/src/shared/lib/i18n";

export type AreaFileErrorType =
  | "file-too-large"
  | "file-empty"
  | "file-format-invalid"
  | "file-area-too-large";

export type AreaFileValidation =
  /** GeoJSON checked in full; `polygons` is the POST /api/custom_areas body. */
  | { ok: true; kind: "geojson"; polygons: Polygon[] }
  /** CSV / zipped shapefile: only type and size are checked here, the
   * backend validates the contents on upload. */
  | { ok: true; kind: "batch" }
  | {
      ok: false;
      errorType: AreaFileErrorType;
      /** The catalog's sentence for the problem; the UI words it. */
      error: AreaFileError;
    };

export interface AreaFileError {
  key: MessageKey;
  values?: Record<string, string | number>;
}

function extractPolygonFeatures(
  geoJsonData: GeoJSON.GeoJSON
): GeoJSON.Feature[] {
  const features: GeoJSON.Feature[] = [];

  if (geoJsonData.type === "Feature") {
    const feature = geoJsonData as GeoJSON.Feature;
    if (
      feature.geometry?.type === "Polygon" ||
      feature.geometry?.type === "MultiPolygon"
    ) {
      features.push(feature);
    }
    return features;
  }

  if (geoJsonData.type === "FeatureCollection") {
    return geoJsonData.features.filter(
      (feature) =>
        feature.geometry?.type === "Polygon" ||
        feature.geometry?.type === "MultiPolygon"
    );
  }

  if (geoJsonData.type === "Polygon" || geoJsonData.type === "MultiPolygon") {
    features.push({
      type: "Feature",
      geometry: geoJsonData,
      properties: {},
    });
  }

  return features;
}

/** Flattens Polygon and MultiPolygon geometries into individual polygons. */
function geometriesToPolygons(
  geometries: Array<Polygon | MultiPolygon | null | undefined>
): Polygon[] {
  const polygons: Polygon[] = [];

  for (const geometry of geometries) {
    if (!geometry) continue;
    if (geometry.type === "Polygon") {
      polygons.push(geometry);
      continue;
    }
    for (const coordinates of geometry.coordinates) {
      polygons.push({ type: "Polygon", coordinates });
    }
  }

  return polygons;
}

/**
 * Validates a custom-area upload before it is sent (map-free). The single
 * source of truth for what the map and dashboard upload dialogs accept.
 */
export async function validateAreaFile(
  file: File
): Promise<AreaFileValidation> {
  if (
    !UPLOAD_FILE_TYPES.some((type) => file.name.toLowerCase().endsWith(type))
  ) {
    return {
      ok: false,
      errorType: "file-format-invalid",
      error: {
        key: "areaUpload.error.unsupportedType",
        values: { types: UPLOAD_FILE_TYPES.join(", ") },
      },
    };
  }

  const isBatch = isBatchUploadFile(file.name);
  const [maxSize, maxSizeMb] = isBatch
    ? [BATCH_UPLOAD_MAX_FILE_SIZE, BATCH_UPLOAD_MAX_FILE_SIZE_MB]
    : [MAX_FILE_SIZE, MAX_FILE_SIZE_MB];

  if (file.size > maxSize) {
    return {
      ok: false,
      errorType: "file-too-large",
      error: { key: "areaUpload.error.tooBig", values: { mb: maxSizeMb } },
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      errorType: "file-empty",
      error: { key: "areaUpload.error.empty" },
    };
  }

  if (isBatch) return { ok: true, kind: "batch" };

  let geoJsonData: GeoJSON.GeoJSON;
  try {
    geoJsonData = JSON.parse(await file.text());
  } catch {
    return {
      ok: false,
      errorType: "file-format-invalid",
      error: { key: "areaUpload.error.invalidJson" },
    };
  }

  if (!geoJsonData || typeof geoJsonData !== "object") {
    return {
      ok: false,
      errorType: "file-format-invalid",
      error: { key: "areaUpload.error.invalidGeojson" },
    };
  }

  const features = extractPolygonFeatures(geoJsonData);
  if (features.length === 0) {
    return {
      ok: false,
      errorType: "file-format-invalid",
      error: { key: "areaUpload.error.noPolygonFeatures" },
    };
  }

  const areaSizeKm2 = calculateAreaKm2({
    type: "FeatureCollection",
    features,
  });

  if (areaSizeKm2 > MAX_AREA_KM2) {
    return {
      ok: false,
      errorType: "file-area-too-large",
      error: {
        key: "areaUpload.error.areaTooLarge",
        values: {
          area: formatAreaWithUnits(areaSizeKm2),
          max: formatAreaWithUnits(MAX_AREA_KM2),
        },
      },
    };
  }

  // MultiPolygons are split rather than dropped: filtering to plain Polygons
  // here is what rejected MultiPolygon-only files on the map.
  const polygons = geometriesToPolygons(
    features.map((feature) => feature.geometry as Polygon | MultiPolygon | null)
  );

  if (polygons.length === 0) {
    return {
      ok: false,
      errorType: "file-format-invalid",
      error: { key: "areaUpload.error.noPolygons" },
    };
  }

  return { ok: true, kind: "geojson", polygons };
}
