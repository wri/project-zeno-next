import { BOUNDARY_LAYER_TEXT } from "@/app/constants/dataset-metadata/boundaries";
import type { DatasetCardInfo } from "@/app/utils/datasetCardInfo";
import { type LayerId, selectLayerOptions } from "@/src/entities/map";

/**
 * What a boundary layer's (i) opens in the dataset info modal: its text,
 * titled with the layer's name. A layer with no text (GADM) has no (i). Built
 * once, so each layer's info is the same object on every read.
 */
export const BOUNDARY_LAYER_INFO: Partial<Record<LayerId, DatasetCardInfo>> =
  Object.fromEntries(
    selectLayerOptions.flatMap(({ id, name }) => {
      const text = BOUNDARY_LAYER_TEXT[id];
      return text ? [[id, { dataset: { dataset_name: name, ...text } }]] : [];
    })
  );
