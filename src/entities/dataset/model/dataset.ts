import type { LayerRef } from "@/app/utils/mapUrlState";

export interface DatasetContextLayer {
  name: string;
  tile_url: string | null;
  source_layer?: string | null; // present => render as MVT vector
  type?: "raster" | "vector"; // optional explicit override from backend
}

// One of a dataset's primary data layers (e.g. LGMS's "agriculture" and
// "lulucf" layers). Siblings are mutually exclusive — only one is on the map
// at a time (see buildDatasetLayers). Distinct from DatasetContextLayer, a
// masking/reference overlay rendered beneath the primary layer.
export interface DatasetLayer {
  name: string;
  tile_url: string;
  start_date?: string;
  end_date?: string;
}

export interface DatasetParameter {
  name: string;
  values: unknown[];
}

// Shape of a dataset_choice nudge `data` entry. Options arrive ranked;
// treat index 0 as recommended.
export interface SuggestedDataset {
  dataset_id: number;
  dataset_name: string;
  context_layer?: string | null;
  parameters?: DatasetParameter[] | null;
  start_date?: string;
  end_date?: string;
  reason?: string;
}

export interface DatasetInfo {
  dataset_id: number;
  dataset_name: string;
  source?: string;
  reason?: string;
  data_layer?: string;
  // Deprecated: mirrors layers[0].tile_url. Kept for callers that haven't
  // migrated to `layers` yet — new code should read `layers` instead.
  tile_url: string;
  // The dataset's primary data layer(s). Always at least one entry. Most
  // datasets have exactly one; LGMS has several, of which one is shown at a
  // time.
  layers?: DatasetLayer[];
  // Name of the one layer (from `layers`) on the map when a dataset has more
  // than one; the rest aren't added to the map at all. Set by pick_dataset,
  // and by deriveContext from the live map when sent back as ui_context.
  selected_layer?: string;
  context_layer?: string | null;
  context_layers?: DatasetContextLayer[];
  parameters?: DatasetParameter[] | null;
  start_date?: string;
  end_date?: string;
  threshold?: number | null;
  summary?: string;
  description?: string;
  methodology?: string;
  cautions?: string;
  citation?: string;
  cadence?: string;
  resolution?: string;
  geographic_coverage?: string;
  provider?: string;
  // The public layer reference for this pick (backend `layer_ref`), held in
  // the URL. Null for a dataset with no map layer; absent from an older API.
  layer_ref?: LayerRef | null;
  [key: string]: unknown; // Allow other properties
}

/**
 * What a dataset row and its info modal display. Both an agent-picked
 * DatasetInfo and a static DatasetCardConfig satisfy it, so neither needs a
 * cast.
 */
export type DatasetDetails = Pick<
  DatasetInfo,
  | "dataset_name"
  | "summary"
  | "description"
  | "methodology"
  | "cautions"
  | "citation"
  | "cadence"
  | "resolution"
  | "geographic_coverage"
  | "provider"
>;
