// From GNW's metadata API, dataset gfw_managed_forests (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const LOGGING_CONCESSIONS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays boundaries of forested areas allocated by governments to companies for harvesting timber and other wood products.",
  description: paragraphs([
    '“Logging concession” refers to an area allocated by a government for harvesting timber and other wood products in a public forest. Logging concessions are distinct from wood fiber concessions, where tree plantations are established for the exclusive production of pulp and paper products. “Concession” is used as a general term for licenses, permits, or other contracts that confer rights to private companies to manage and extract timber and other wood products from public forests; terminology varies at the national level, however, and includes "forest permits," "tenures," "licenses," and other terms.',
    "This data set displays logging concessions as a single layer assembled by aggregating data for multiple countries. The data may come from government agencies, NGOs, or other organizations and varies by date and data sources. Only active or available concessions are included in this layer. Inactive or expired concessions are excluded as defined by the dataset source.",
    "As available, additional data source information is linked below:",
    bullets([
      "[Cambodia](https://www.licadho-cambodia.org/land_concessions/)",
      "[Cameroon](https://data-mefcp.opendata.arcgis.com/datasets/mefcp::permis-dexploitation-et-dam%C3%A9nagement-/explore)",
      "[Democratic Republic of the Congo](https://cod-data.forest-atlas.org/datasets/medd::concession-forestiere2025/about)",
      "[Gabon](https://gab.forest-atlas.org/)",
      "[Liberia](https://lbr.forest-atlas.org/pages/map)",
      "[Suriname](https://gonini.sbb.sr/)",
    ]),
    "If you are aware of concession data for additional countries, please email us at [gnw@wri.org](mailto:gnw@wri.org).",
  ]),
  cautions: paragraphs([
    "This layer is a compilation of concession data from various countries and sources. The quality of these data can vary depending on the source and may not reflect the most current data available. This layer may not be comprehensive of all existing concessions in a country, and the location of certain concessions can be inaccurate.",
    "**Disclaimer:** Indonesia logging concessions data were obtained from the Ministry of Forestry in 2021, a period when the Ministry opened access to this data. Public download of this data is no longer available, so it can be viewed but not downloaded. Public download is also unavailable for Gabon logging concessions due to government policies, so they can be viewed but not downloaded.",
  ]),
  citation: `“Logging concessions.” Global Forest Watch. ${link("https://datasets.wri.org/datasets/logging-concessions-v2025")}`,
  cadence: "varies by source",
  geographic_coverage: "13 countries",
  provider: "GFW",
};
