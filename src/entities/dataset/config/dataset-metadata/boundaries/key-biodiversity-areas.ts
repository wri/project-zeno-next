// From GNW's metadata API, dataset birdlife_key_biodiversity_areas (see index.ts).

import { link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

const KBA_SITE = "http://www.keybiodiversityareas.org";

export const KEY_BIODIVERSITY_AREAS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays Key Biodiversity Areas, defined as 'sites contributing significantly to the global persistence of biodiversity'.",
  description: paragraphs([
    `Full details of each KBA, including information on their biodiversity importance, can be viewed at ${link(KBA_SITE)}. The criteria by which KBAs are identified are described in the Global Standard for the Identification of Key Biodiversity Areas (IUCN 2016). Sites qualify as global KBAs if they meet one or more of 11 criteria, clustered into five categories: threatened biodiversity; geographically restricted biodiversity; ecological integrity; biological processes; and irreplaceability. The KBA criteria can be applied to species and ecosystems in terrestrial, inland water and marine environments. Although not all KBA criteria may be relevant to all elements of biodiversity, the thresholds associated with each of the criteria may be applied across all taxonomic groups (other than micro-organisms) and ecosystems. The KBA identification process is a highly inclusive, consultative and bottom-up exercise. Although anyone with appropriate scientific data may propose a site to qualify as a KBA, consultation with stakeholders at the national level (both non-governmental and governmental organizations) is required during the proposal process.`,
    "The KBA Partnership brings together 13 of the world’s largest international conservation organizations to map, monitor and conserve the most important places for life on earth.",
    `For further information, visit ${link(KBA_SITE)}.`,
  ]),
  cautions: `Note that KBAs have not yet been identified comprehensively in every country for all species groups and biodiversity features. See further details at ${link(KBA_SITE)}.`,
  citation: `BirdLife International (2024) World Database of Key Biodiversity Areas. Developed by the KBA Partnership: BirdLife International, International Union for the Conservation of Nature, American Bird Conservancy, Amphibian Survival Alliance, Conservation International, Critical Ecosystem Partnership Fund, Global Environment Facility, Re:wild, NatureServe, Rainforest Trust, Royal Society for the Protection of Birds, Wildlife Conservation Society and World Wildlife Fund. September 2024 version. Available at ${link("https://www.keybiodiversityareas.org/request-gis-data")}.`,
  cadence: "twice a year",
  geographic_coverage: "global",
  provider: "BirdLife International",
};
