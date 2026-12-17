import type { DatasetCardConfig } from "@/app/constants/datasets";
import type { DatasetDetails } from "@/src/entities/dataset";

export type DatasetMetadata = Pick<
  DatasetCardConfig,
  "summary" | "description" | "methodology" | "cautions" | "citation"
>;

/**
 * A boundary layer's info text and facts. Its name is the layer's own, from
 * the map's list of boundary layers. Every layer has all of these fields.
 */
export type BoundaryLayerMetadata = Required<
  Pick<
    DatasetDetails,
    | "summary"
    | "description"
    | "cautions"
    | "citation"
    | "cadence"
    | "geographic_coverage"
    | "provider"
  >
>;
