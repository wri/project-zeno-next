// From GNW's metadata API, dataset gfw_wood_fiber (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const WOOD_FIBER_CONCESSIONS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays boundaries of areas allocated by governments to private companies for tree plantations for production of timber and wood pulp for paper and paper products.",
  description: paragraphs([
    "“Wood fiber concession” refers to an area allocated by a government or other body for establishment of fast-growing tree plantations for the production of timber and wood pulp for paper and paper products.",
    "This data set displays wood fiber concessions as a single layer assembled by aggregating concession data for multiple countries. The data may come from government agencies, NGOs, or other organizations and varies by date and source.",
    "As available, additional source information is linked below:",
    bullets([
      "[Cambodia](https://www.licadho-cambodia.org/land_concessions/)",
      "[Malaysia](https://rimbawatchmy.com/forestTracker)",
    ]),
    "If you are aware of concession data for additional countries, please email us at [gnw@wri.org](mailto:gnw@wri.org).",
  ]),
  cautions: paragraphs([
    "This layer is a compilation of concession data from various countries and sources. The quality of these data can vary depending on the source. This layer may not include all existing concessions in a country, and the location of certain concessions can be inaccurate.",
    "**Disclaimer:** Indonesia wood fiber concessions data were obtained from the Ministry of Environment and Forestry in 2021, a period when the Ministry opened access to this data. Public download of this data is no longer available, so it can be viewed but not downloaded.",
  ]),
  citation: `“Wood fiber concessions.” Global Forest Watch. ${link("https://datasets.wri.org/datasets/wood-fiber-concessions-v2025")}`,
  cadence: "varies by source",
  geographic_coverage: "4 countries",
  provider: "GFW",
};
