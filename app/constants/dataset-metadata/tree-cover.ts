// Text copied from the project-zeno catalog (src/agent/datasets/catalog/tree_cover.yml, main 5626d01b).

import type { DatasetMetadata } from "./types";

export const TREE_COVER_METADATA: DatasetMetadata = {
  description:
    "Tree Cover (Hansen/UMD/GLAD) provides global percent tree canopy cover at 30-meter resolution for the years 2000, based on Landsat 7 imagery. It represents the density of vegetation over 5 meters tall, including both natural forests and plantations. This dataset is useful for establishing historical baselines and comparing tree cover density across different landscapes.",
  methodology:
    'This data set, a collaboration between the GLAD (Global Land Analysis & Discovery) lab at the University of Maryland, Google, USGS, and NASA, displays tree cover over all global land (except for Antarctica and a number of Arctic islands) for the years 2000 at 30 x 30 meter resolution. "Percent tree cover" is defined as the density of tree canopy coverage of the land surface and is color-coded by density bracket (see legend).',
  cautions:
    'For the purpose of this study, "tree cover" was defined as all vegetation taller than 5 meters in height. "Tree cover" is the biophysical presence of trees and may take the form of natural forests or plantations existing over a range of canopy densities.',
  citation:
    'Use the following credit when these data are displayed: Source: Hansen/UMD/Google/USGS/NASA, accessed through Global Forest Watch Use the following credit when these data are cited: Hansen, M. C., P. V. Potapov, R. Moore, M. Hancher, S. A. Turubanova, A. Tyukavina, D. Thau, S. V. Stehman, S. J. Goetz, T. R. Loveland, A. Kommareddy, A. Egorov, L. Chini, C. O. Justice, and J. R. G. Townshend. 2013. "High-Resolution Global Maps of 21st-Century Forest Cover Change." Science 342 (15 November): 850-53. Data available on-line from: [UMD Tree Cover Data](https://glad.umd.edu/dataset/global-2010-tree-cover-30-m). Accessed through Global Forest Watch on <date>. [www.globalforestwatch.org](https://www.globalforestwatch.org)',
};
