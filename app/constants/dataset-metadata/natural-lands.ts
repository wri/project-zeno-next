// Text from the project-zeno catalog (src/agent/datasets/catalog/sbtn_natural_lands_map.yml, main 5626d01b), edited for display in the app on 2026-12-11 (formatting and clear errors). The catalog YAML still has the original text.

import { bullets, paragraphs } from "@/src/shared/lib/markdown";
import type { DatasetMetadata } from "./types";

// The first paragraph of the description only, which the single-class context
// layers (natural forest, and the like) show beside their own legend.
export const NATURAL_LANDS_LAYER_DESCRIPTION =
  "The SBTN Natural Lands Map v1.1 is a 2020 baseline map of natural and non-natural land covers intended for use by companies setting science-based targets for nature, specifically the SBTN Land target #1: no conversion of natural ecosystems. This map is global with 30 m resolution and was made by compiling existing global and regional data including the GLAD Global Land Cover and Change data, ESA WorldCover, and many other land cover and use datasets.";

export const NATURAL_LANDS_METADATA: DatasetMetadata = {
  description: paragraphs([
    NATURAL_LANDS_LAYER_DESCRIPTION,
    '"Natural" and "non-natural" definitions were adapted from the Accountability Framework initiative\'s definition of a natural ecosystem as "one that substantially resembles - in terms of species composition, structure, and ecological function - what would be found in a given area in the absence of major human impacts" and can include managed ecosystems as well as degraded ecosystems that are expected to regenerate either naturally or through management (AFi 2024). The SBTN Natural Lands Map operationalizes this definition by using proxies based on available data that align with AFi guidance to the extent possible.',
    "Classes include the following natural classes:",
    bullets([
      "natural forests",
      "natural short vegetation",
      "natural water",
      "mangroves",
      "bare",
      "snow",
      "wet natural forests",
      "natural peat forests",
      "wet natural short vegetation",
      "natural peat short vegetation",
    ]),
    "Classes include the following non-natural classes:",
    bullets([
      "crop",
      "built",
      "non-natural tree cover",
      "non-natural short vegetation",
      "non-natural water",
      "wet non-natural tree cover",
      "non-natural peat tree cover",
      "wet non-natural short vegetation",
      "non-natural peat short vegetation",
      "non-natural bare",
    ]),
  ]),
  methodology:
    "The SBTN Natural Lands Map is a compilation of many global and regional land cover and land use datasets through a decision tree to disaggregate natural land from non-natural lands, according to the definition of natural by the Accountability Framework. Global land cover and use datasets were overlaid with a hierarchy by land cover class, and then regional data replaced the global data, where available. The binary natural/non-natural classes were validated independently by IIASA.",
  cautions: paragraphs([
    'The map\'s definitions of "natural" and "non-natural" may not match all uses of the term "natural", so users should exercise caution when using this map outside the context of conversion-free supply chains.',
    "This map overestimates the extent of natural lands, and while remote sensing data, on which the map is based, can provide powerful insights, additional field work should be used for validation and to understand local dynamics. Caution should be used if calculating areas with the SBTN Natural Lands Map.",
    "Natural forests include the following classes: natural forest, natural peat forests, wet natural forests, and mangroves.",
  ]),
  citation:
    'Mazur, E., M. Sims, E. Goldman, M. Schneider, M.D. Pirri, C.R. Beatty, F. Stolle, M. Stevenson. 2025. "SBTN Natural Lands Map v1.1: Technical Documentation". Science Based Targets for Land Version 1 - Supplementary Material. Science Based Targets Network. [SBTN Natural Lands Map Technical Documentation](https://sciencebasedtargetsnetwork.org/wp-content/uploads/2025/02/Technical-Guidance-2025-Step3-Land-v1_1-Natural-Lands-Map.pdf)',
};
