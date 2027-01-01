// From GNW's metadata API, dataset landmark_ip_lc_and_indicative_poly (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const INDIGENOUS_LANDS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Depicts Indigenous Peoples’ and local communities’ lands and territories (polygon), classified according to a standard global typology based on identity (Indigenous or community) and legal recognition status.",
  description: paragraphs([
    "The LandMark Indigenous and Community Lands dataset is the product of an ongoing initiative to map and document the collectively held and used lands and natural resources of Indigenous Peoples and local communities globally ([landmarkmap.org](https://landmarkmap.org/)). LandMark aggregates maps from numerous local, national, and regional sources into one standardized global dataset based on identity (Indigenous Peoples or local community) and legal recognition status (acknowledged or not acknowledged by government). These areas are displayed as polygons (boundaries).",
    "The dataset is not complete – experts believe that 50% or more of the world’s land is held or used by Indigenous Peoples and local communities, while coverage of this dataset is a fraction of this; therefore, the absence of data does not mean an absence of Indigenous or community land. Data contributions can be submitted to [LandMark](https://www.landmarkmap.org/data-methods/contribute-or-suggest).",
    "Categories of LandMark Indigenous and community lands are defined as follows:",
    bullets([
      "**Indigenous Lands - Acknowledged by Government:** lands that are recognized in law as being held or used by peoples who self-identify as Indigenous",
      "**Indigenous Lands - Not acknowledged by Government:** lands that are held or used by peoples who self-identify as Indigenous, but the lands are not recognized as such in law; includes lands that are in process of obtaining recognition or customary tenure with no recognition in process",
      "**Community Lands - Acknowledged by Government:** lands that are recognized in law as being held or used by local communities",
      "**Community Lands - Not acknowledged by Government:** lands that are held or used by local communities, but the lands are not recognized as such in law; includes lands that are in process of obtaining recognition or customary tenure with no recognition in process",
      "**Indicative Areas of Indigenous and Community Lands:** areas where Indigenous- and community-held lands are likely to exist, but the clear delimitation and/or recognition status of these lands is not currently available. The purpose of this category is to promote awareness of the extent of Indigenous Peoples’ and local communities’ lands even in the absence of detailed demarcation data.",
    ]),
    "More information about the data and typology can be found on LandMark’s [methodology page](https://landmarkmap.org/data-methods/methodology).",
  ]),
  cautions: paragraphs([
    "This data has been assembled from a variety of contributors and sources via the [LandMark initiative](https://landmarkmap.org/). Even though a country or area does not have coverage in this data set, Indigenous Peoples and local communities may still hold or use land. The absence of data does not indicate the absence of Indigenous or community land.",
    // The map pins this release (boundary-layers.ts); the facts give the
    // source's own update frequency.
    "The map shows the June 2025 release.",
  ]),
  citation: `LandMark, 2025. “Indigenous and Community Lands.” ${link("https://www.landmarkmap.org")}.`,
  cadence: "quarterly",
  geographic_coverage: "global, with gaps",
  provider: "LandMark",
};
