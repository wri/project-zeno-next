import type { FeatureCollection } from "geojson";

export interface AOI {
  name: string;
  // The label a concession was picked by on the map, when the backend stores
  // it under its cleaned name. Absent for every other area.
  display_name?: string;
  src_id: string;
  source: string;
  subtype: string;
  geometry?: FeatureCollection; // Optional since it may not be included in the initial response
  bbox?: [number, number, number, number]; // [west, south, east, north] — may cross dateline (west > east)
}

export interface AOISelection {
  name: string;
  aois: AOI[];
}
