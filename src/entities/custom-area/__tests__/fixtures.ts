import { QueryClient } from "@tanstack/react-query";

import { UPLOAD_REQUIREMENTS_QUERY_KEY } from "../api/use-upload-requirements";
import { UploadRequirementsSchema } from "../model/upload-requirements";

/**
 * The upload rules for tests in any slice that shows or checks them. The
 * parsed fixture comes from the parser, so the two stay in step.
 */
export const REQUIREMENTS_PATH = "/api/custom_areas/upload/requirements";

/** The upload rules as staging served them on 2026-12-17. */
export const REQUIREMENTS_WIRE = {
  formats: [
    { label: "CSV", extensions: [".csv"], note: "UTF-8, with WKT shapes." },
    { label: "Zipped shapefile", extensions: [".zip"], note: "With a .prj." },
    {
      label: "GeoJSON",
      extensions: [".geojson", ".json"],
      note: "A FeatureCollection or a single Feature.",
    },
  ],
  max_file_bytes: 10 * 1024 * 1024,
  max_uncompressed_bytes: 200 * 1024 * 1024,
  max_areas: 500,
  max_area_km2: 10000,
  min_area_km2: null,
  buffer: null,
  name_fallback: "<file name> <n>",
};

/** The same rules as the dialog reads them. */
export const REQUIREMENTS = UploadRequirementsSchema.parse(REQUIREMENTS_WIRE);

/**
 * A query client that already holds the upload rules, so a test that is not
 * about loading them never fetches them. Failed queries are not retried.
 */
export function queryClientWithRequirements(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(UPLOAD_REQUIREMENTS_QUERY_KEY, REQUIREMENTS);
  return client;
}
