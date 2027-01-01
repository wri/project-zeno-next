// From GNW's metadata API, dataset gfw_oil_palm (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const OIL_PALM_CONCESSIONS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays boundaries of areas allocated by governments to companies for oil palm plantations.",
  description: paragraphs([
    "“Oil palm concession” refers to an area allocated by a government or other body for industrial-scale oil palm plantations.",
    "This data set displays oil palm concessions as a single layer assembled by aggregating concession data for multiple countries. The data may come from government agencies, NGOs, or other organizations and varies by date and data sources. Only active or available concessions are included in this layer. Inactive or expired concessions are excluded as defined by the dataset source.",
    "As available, additional data source information is linked below:",
    bullets([
      "[Cambodia](https://www.licadho-cambodia.org/land_concessions/)",
      "[Cameroon](https://data-minfof.opendata.arcgis.com/documents/3fd45b4e10b7472181be604127ca1517/about)",
      "[Democratic Republic of the Congo](https://cod-data.forest-atlas.org/datasets/medd::plantations-3/about)",
      "[Malaysia](https://rimbawatchmy.com/forestTracker)",
    ]),
    "If you are aware of concession data for additional countries, please email us at [gnw@wri.org](mailto:gnw@wri.org).",
  ]),
  cautions: paragraphs([
    "This layer is a compilation of concession data from various countries and sources. The quality of these data can vary depending on the source. This layer may not include all existing concessions in a country, and the location of certain concessions can be inaccurate.",
    "**Disclaimer:** Indonesia oil palm concessions data were obtained from the Ministry of Forestry in 2012, a period when the Ministry opened access to this data. Public download of this data is no longer available, so it can be viewed but not downloaded.",
  ]),
  citation: `“Oil palm concessions.” Global Forest Watch. ${link("https://datasets.wri.org/datasets/oil-palm-concessions-v2025")}`,
  cadence: "varies by source",
  geographic_coverage: "8 countries",
  provider: "GFW",
};
