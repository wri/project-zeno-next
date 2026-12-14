// Text from the project-zeno catalog (src/agent/datasets/catalog/tree_cover_loss_from_fires.yml, main 5626d01b), edited for display in the app on 2026-12-11 (formatting and clear errors). The catalog YAML still has the original text.

import { link, paragraphs } from "@/src/shared/lib/markdown";
import type { DatasetMetadata } from "./types";

export const TREE_COVER_LOSS_FIRES_METADATA: DatasetMetadata = {
  description:
    "Tree Cover Loss From Fires (Hansen/UMD/GLAD) measures areas of tree cover loss due to fire compared to all other drivers across all global land (except Antarctica and other Arctic islands) at approximately 30 × 30-meter resolution.",
  methodology: paragraphs([
    "This data is produced by the [Global Land Analysis & Discovery (GLAD) lab](https://glad.geog.umd.edu/) at the University of Maryland (UMD) and measures areas of tree cover loss due to fire compared to all other drivers across all global land (except Antarctica and other Arctic islands) at approximately 30 × 30-meter resolution. The data were generated using global Landsat-based annual change detection metrics for 2001-2025 as input data to a set of regionally calibrated classification tree ensemble models. The result of the mapping process can be viewed as a set of binary maps (tree cover loss due to fire vs. tree cover loss due to all other drivers).",
    "In this data set, “tree cover” is defined as all vegetation greater than 5 meters in height and may take the form of natural forests or plantations across a range of canopy densities. Tree cover loss is defined as “stand replacement disturbance” which is clearing of at least half of tree cover within a 30-meter pixel. The exact threshold is variable both through space and time and is biome-dependent. Tree cover loss due to fire may be caused by natural or human-induced fire activity.",
    "The analysis method for the base tree cover loss map on GFW that is used as input for this dataset has been modified in numerous ways to improve detection of boreal loss due to fire, smallholder rotation agriculture in tropical forests, selective logging, and short cycle plantations for data covering the 2011-2025 period. Due to these changes, comparing trends across the 2000-2010 and 2011-2025 periods should be [performed with caution](https://www.globalforestwatch.org/blog/data/20-years-global-tree-cover-loss-data-trends/). You can read more about updates to the tree cover loss modeling process in the [Global Forest Change 2023 v1.11 update notes](https://storage.googleapis.com/earthenginepartners-hansen/GFC-2023-v1.11/download.html).",
    "When zoomed out (< zoom level 13), pixels of loss are shaded according to the density of loss at the 30 x 30-meter scale. Pixels with darker shading represent areas with a higher concentration of tree cover loss, whereas pixels with lighter shading indicate a lower concentration of tree cover loss. There is no variation in pixel shading when the data is at full resolution (≥ zoom level 13).",
    "The tree cover density of the displayed data varies according to the selection. The map legend shows the canopy density threshold in use.",
  ]),
  cautions: paragraphs([
    "Tree cover is defined as all vegetation greater than 5 meters in height and may take the form of natural forests or plantations across a range of canopy densities. Tree cover loss is defined as “stand replacement disturbance” which is considered to be clearing of at least half of tree cover within a 30-meter pixel. The exact threshold is variable both through space and time and is biome-dependent. This may not necessarily equate to deforestation.",
    "This dataset does not include low-intensity and understory forest fires that do not result in substantial tree canopy loss at the scale of a 30 m pixel. Fires within recent forest loss due to other drivers are also excluded. Therefore, this data does not include the burning of felled logs following mechanical canopy removal, which is common in slash and burn agriculture and large-scale deforestation.",
    "Consistent with the global tree cover loss map on GFW, this data only maps the first stand replacing forest disturbance for each pixel between 2001 and 2025. Areas of tree cover loss due to fire that occurred when forest regrowth followed an initial disturbance early in the study period are not detected in this data.",
    "Comparing trends across the 2000-2010 and 2011-2025 periods should be [performed with caution](https://www.globalforestwatch.org/blog/data/20-years-global-tree-cover-loss-data-trends/).",
  ]),
  citation: paragraphs([
    `Tyukavina, A., P. Potapov, M.C. Hansen, A.H. Pickens, S.V. Stehman, S. Turubanova, D. Parker, et al. 2022. “Global Trends of Forest Loss Due to Fire From 2001 to 2019.” Frontiers in Remote Sensing 3. ${link("https://www.frontiersin.org/journals/remote-sensing/articles/10.3389/frsen.2022.825190/")}`,
    `Data available at ${link("https://glad.umd.edu/dataset/Fire_GFL/")}`,
  ]),
};
