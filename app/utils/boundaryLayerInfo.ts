import {
  INDIGENOUS_LANDS_METADATA,
  KEY_BIODIVERSITY_AREAS_METADATA,
  LOGGING_CONCESSIONS_METADATA,
  MINING_CONCESSIONS_METADATA,
  OIL_PALM_CONCESSIONS_METADATA,
  PROTECTED_AREAS_METADATA,
  RSPO_OIL_PALM_CONCESSIONS_METADATA,
  WOOD_FIBER_CONCESSIONS_METADATA,
} from "@/app/constants/dataset-metadata/boundaries";
import type { BoundaryLayerMetadata } from "@/app/constants/dataset-metadata/types";
import type { DatasetCardInfo } from "@/app/utils/datasetCardInfo";
import { type LayerId, selectLayerOptions } from "@/src/entities/map";

// Every boundary layer but GADM, which has no text, so a new layer fails
// typecheck until it has some.
const BOUNDARY_LAYER_TEXT: Record<
  Exclude<LayerId, "GADM">,
  BoundaryLayerMetadata
> = {
  KBA: KEY_BIODIVERSITY_AREAS_METADATA,
  WDPA: PROTECTED_AREAS_METADATA,
  LandMark: INDIGENOUS_LANDS_METADATA,
  LOGGING: LOGGING_CONCESSIONS_METADATA,
  MINING: MINING_CONCESSIONS_METADATA,
  OIL_PALM: OIL_PALM_CONCESSIONS_METADATA,
  RSPO_OIL_PALM: RSPO_OIL_PALM_CONCESSIONS_METADATA,
  WOOD_FIBER: WOOD_FIBER_CONCESSIONS_METADATA,
};

/**
 * What a boundary layer's (i) opens in the dataset info modal: its text,
 * titled with the layer's name. GADM has none, so it has no (i). Built once,
 * so each layer's info is the same object on every read.
 */
export const BOUNDARY_LAYER_INFO: Partial<Record<LayerId, DatasetCardInfo>> =
  Object.fromEntries(
    selectLayerOptions.flatMap(({ id, name }) =>
      id === "GADM"
        ? []
        : [
            [
              id,
              { dataset: { dataset_name: name, ...BOUNDARY_LAYER_TEXT[id] } },
            ],
          ]
    )
  );
