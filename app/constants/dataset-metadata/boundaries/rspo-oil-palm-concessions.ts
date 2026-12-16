// From GNW's metadata API, dataset rspo_oil_palm (see index.ts).

import { paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const RSPO_OIL_PALM_CONCESSIONS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays the concession boundaries of RSPO member companies, including both certified and non-certified concessions.",
  description:
    "This data layer displays the concession boundaries of Roundtable on Sustainable Palm Oil (RSPO) members through November 2025. Concession boundaries are submitted by RSPO members as well as processor and trader members.",
  cautions: paragraphs([
    "RSPO concession boundaries were accessed from GeoRSPO. Plantation boundaries published on GeoRSPO cover all RSPO member concessions globally, except for Indonesia due to data sharing restrictions.",
    "Note that some polygons overlap or are duplicated in the dataset.",
  ]),
  citation:
    "Roundtable on Sustainable Palm Oil (RSPO) Member Companies. Compiled by RSPO Secretariat. “RSPO Oil Palm Concessions.”",
  cadence: "varies",
  geographic_coverage: "27 countries",
  provider: "RSPO",
};
