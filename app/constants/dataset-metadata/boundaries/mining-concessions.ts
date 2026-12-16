// From GNW's metadata API, dataset gfw_mining_concessions (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const MINING_CONCESSIONS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays boundaries of areas allocated by governments to companies for extraction of minerals.",
  description: paragraphs([
    '“Mining concession” refers to an area allocated by a government or other body for the extraction of minerals. The terminology for these areas varies from country to country. “Concession” is used as a general term for licenses, permits, or other contracts that confer rights to private companies to manage and extract minerals from public lands; terminology varies at the national level, however, and includes mineral or mining "permits," "tenures," "licenses," and other terms.',
    "This data set displays mining concessions as a single layer assembled by aggregating concession data for multiple countries. The data may come from government agencies, NGOs, or other organizations and vary by date and source. Only active or available concessions are included in this layer. Inactive or expired concessions are excluded as defined by the dataset source.",
    "As available, additional data source information is linked below:",
    bullets([
      "[Brazil](https://dados.gov.br/dados/conjuntos-dados/sistema-de-informacoes-geograficas-da-mineracao-sigmine)",
      "[Cameroon](https://data-minfof.opendata.arcgis.com/documents/9a3c4d1e65db401f9fd5b14bf50977de/about)",
      "[Cambodia](https://data.opendevelopmentcambodia.net/en/dataset/mining-license-in-cambodia-1995-2014-type-dataset)",
      "[Colombia](https://sites.google.com/site/tierraminada/)",
      "[Democratic Republic of the Congo](https://cod-data.forest-atlas.org/datasets/medd::mining-permits/about)",
      "[Malaysia](https://rimbawatchmy.com/forestTracker)",
      "[Peru](https://geocatmin.ingemmet.gob.pe/geocatmin/)",
      "[Suriname](https://gonini.sbb.sr/)",
      "[Zambia](https://www.znsdi.net)",
    ]),
    "If you are aware of concession data for additional countries, please email us at [gnw@wri.org](mailto:gnw@wri.org).",
  ]),
  cautions: paragraphs([
    "This layer is a compilation of concession data from various countries and sources. The quality of these data can vary depending on the source. This layer may not include all existing concessions in a country, and the location of certain concessions can be inaccurate.",
    "The Colombia mining concessions data provided by Tierra Minada includes special concession zones for groups such as Indigenous and community groups.",
    "**Disclaimer:** Indonesia mining concessions data were obtained from the Ministry of Energy and Mineral Resources in 2021, a period when the Ministry opened access to this data. Public download of this data is no longer available, so it can be viewed but not downloaded.",
  ]),
  citation: `“Mining concessions.” Global Forest Watch. ${link("https://datasets.wri.org/datasets/mining-concessions-v2025")}`,
  cadence: "varies by source",
  geographic_coverage: "14 countries",
  provider: "GFW",
};
