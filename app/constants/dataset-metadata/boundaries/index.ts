// The info text of the map's boundary layers, for their (i) buttons. Each file
// names the dataset whose text it holds: the one its layer's tiles come from
// (`sourceLayer` in src/entities/map). The text was copied from GNW's metadata
// API on 2026-12-14 and edited for display in the app (formatting and clear
// errors). It lives here until the backend serves it. Administrative Areas
// (GADM) has no text in the API, so its entry is null.

import type { LayerId } from "@/src/entities/map";

import type { BoundaryLayerMetadata } from "../types";
import { INDIGENOUS_LANDS_METADATA } from "./indigenous-lands";
import { KEY_BIODIVERSITY_AREAS_METADATA } from "./key-biodiversity-areas";
import { LOGGING_CONCESSIONS_METADATA } from "./logging-concessions";
import { MINING_CONCESSIONS_METADATA } from "./mining-concessions";
import { OIL_PALM_CONCESSIONS_METADATA } from "./oil-palm-concessions";
import { PROTECTED_AREAS_METADATA } from "./protected-areas";
import { RSPO_OIL_PALM_CONCESSIONS_METADATA } from "./rspo-oil-palm-concessions";
import { WOOD_FIBER_CONCESSIONS_METADATA } from "./wood-fiber-concessions";

/**
 * Each boundary layer's text, by layer id. Null for a layer with none, which
 * gets no (i). A new layer fails typecheck until it has an entry.
 */
export const BOUNDARY_LAYER_TEXT: Record<
  LayerId,
  BoundaryLayerMetadata | null
> = {
  GADM: null,
  KBA: KEY_BIODIVERSITY_AREAS_METADATA,
  WDPA: PROTECTED_AREAS_METADATA,
  LandMark: INDIGENOUS_LANDS_METADATA,
  LOGGING: LOGGING_CONCESSIONS_METADATA,
  MINING: MINING_CONCESSIONS_METADATA,
  OIL_PALM: OIL_PALM_CONCESSIONS_METADATA,
  RSPO_OIL_PALM: RSPO_OIL_PALM_CONCESSIONS_METADATA,
  WOOD_FIBER: WOOD_FIBER_CONCESSIONS_METADATA,
};
