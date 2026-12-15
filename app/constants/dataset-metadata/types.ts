import type { DatasetCardConfig } from "@/app/constants/datasets";
import type { DatasetDetails } from "@/src/entities/dataset";

export type DatasetMetadata = Pick<
  DatasetCardConfig,
  "summary" | "description" | "methodology" | "cautions" | "citation"
>;

/**
 * A boundary layer's info text and facts. Its name is the layer's own, from
 * the map's list of boundary layers.
 */
export type BoundaryLayerMetadata = Omit<DatasetDetails, "dataset_name">;
