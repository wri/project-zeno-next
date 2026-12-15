// From GNW's metadata API, dataset wdpa_protected_areas (see index.ts).

import { bullets, link, paragraphs } from "@/src/shared/lib/markdown";
import type { BoundaryLayerMetadata } from "../types";

export const PROTECTED_AREAS_METADATA: BoundaryLayerMetadata = {
  summary:
    "Displays areas that are legally protected according to various designations (e.g., national parks, state reserves, and wildlife reserves) and managed to achieve conservation objectives.",
  description: paragraphs([
    "The World Database on Protected Areas (WDPA) is the most comprehensive global spatial data set on marine and terrestrial protected areas available. Protected area data are provided via [Protected Planet](http://protectedplanet.net), the online interface for the World Database on Protected Areas (WDPA). The WDPA is a joint initiative of the IUCN and UNEP-WCMC to compile spatially referenced information about protected areas.",
    "**[IUCN Management Categories](http://www.iucn.org/theme/protected-areas/about/categories)**",
    "Not all protected areas receive the same degree of protection. While some have strict guidelines designed to preserve intact ecosystems, others allow for sustainable land use, often including limited resource extraction. In addition, not all countries use the same terminology when designating a protected area. Accordingly, the [International Union for Conservation of Nature](http://www.iucn.org/) defined universal management categories that stipulate the level of protection for most protected areas.",
    "As you explore protected areas on the map, note each area’s designation and the explanations below to better understand the degree to which it is protected.",
    bullets([
      "**Ia. Strict Nature Reserves.** Protected areas designed to preserve biodiversity and all geological features. Limited human use (e.g., scientific study, education) is allowed and carefully monitored. Strict Nature Reserves are often used to understand the impact of indirect human disturbance (e.g., burning fossil fuels) because of the area’s high level of preservation. Other common designations: Biological Reserve, Botanical Reserve.",
      "**Ib. Wilderness Areas.** Protected areas managed to preserve ecosystem processes with limited human use. Wilderness Areas cannot contain modern infrastructure (e.g., a visitor’s center), but they allow for local Indigenous groups to maintain subsistence lifestyles. These areas are often established to restore disturbed environments. Other common designations: Wilderness Reserve, Wildlife Area.",
      "**II. National Parks.** Protected areas designed to preserve large-scale ecosystems and support human visitation. With conservation as a priority, these areas allow infrastructure and contribute to the local economy by providing opportunities for environmental education and recreation. Other common designations: State Park, Class A Park, Park Reserve, Provincial Park.",
      "**III. Natural Monuments or Features.** Areas established to protect a specific natural feature (e.g., cave, grove) or human-made monument with significant historical, spiritual, or environmental importance and the immediate surroundings. Accordingly, Natural Monuments or Features are typically smaller in area and have high human impact resulting from visitor traffic. Other common designations: Natural Features Reserve, Nature Monument, Botanical Garden.",
      "**IV. Habitat and Species Management Areas.** Areas designed to conserve specific wildlife populations and/or habitats. Habitat and Species Management Areas often exist within a larger ecosystem or protected area and are carefully managed (e.g., through hunting abatement or habitat restoration) to conserve a target species or habitat. Other common designations: National Wildlife Refuge, State Wildlife Management Area, Faunal Reserve, Zakaznik (Russia), Provincial Reserve, Wildlife Sanctuary.",
      "**V. Protected Landscapes and Seascapes.** Protected areas with ecological, biological, or cultural importance that have been shaped by human use of the landscape. Protected landscapes and seascapes typically cover entire bodies of land or ocean and allow for a number of for-profit activities (e.g., ecotourism) in accordance with the region’s management plan. Other common designations: National Forest, State Natural Area, Environmental Protection Area, Protected Area, Quasi National Park (Japan), Nature Reserve.",
      "**VI. Protected Areas with Sustainable Use of Natural Resources.** Areas designed to manage natural resources and uphold the livelihoods of surrounding communities. These regions have a low level of human occupation, small-scale developments (i.e., not industrial), and part of the landscape in its natural condition. Other common designations: Wildlife Reserve, Biosphere Reserve, Forest Reserve, Protective Zone, National Forest, Natural and National Reserves, Reserve, Multiple Use Reserve, Municipal Reserve.",
      "[UNESCO-MAB Biosphere Reserves](http://www.unesco.org/new/en/natural-sciences/environment/ecological-sciences/biosphere-reserves/): areas under UNESCO’s Man and the Biosphere Programme designated to “promote sustainable development based on local community efforts and sound science.”",
      "[World Heritage Sites](http://whc.unesco.org/): areas considered to have “outstanding universal value” and meet at least one of [ten criteria](http://whc.unesco.org/en/criteria/).",
      "[Ramsar Sites—Wetlands of International Importance](http://www.ramsar.org/): wetlands that hold significant value designated under the Ramsar Convention on Wetlands.",
    ]),
  ]),
  cautions: paragraphs([
    "Boundaries come from a variety of sources, with varying accuracy, up-to-dateness, and resolution. Data for some countries may be imprecise, miss some protected areas, or include boundaries that have since been canceled.",
    "Protected area designations, such as “National Park,” can be applied differently in different countries and may be associated with different IUCN categories. Only areas that meet the IUCN [definition of protected areas](http://www.iucn.org/theme/protected-areas/about) are collected by WDPA, and thus the data may differ from national-level data on protected areas.",
    "Protected areas with no boundary data are displayed as boxes which represent the reported protected area size. The box is centered around a single point location and the borders do not indicate the real boundary of the protected area.",
    // The map pins this release (boundary-layers.ts); the facts give the
    // source's own update frequency.
    "The map shows the July 2024 release.",
  ]),
  citation: `IUCN and UNEP-WCMC (2022), The World Database on Protected Areas (WDPA) [On-line], Cambridge, UK: UNEP-WCMC. Available at: ${link("https://www.protectedplanet.net")}.`,
  cadence: "several times a year",
  geographic_coverage: "global",
  provider: "UNEP-WCMC and IUCN",
};
