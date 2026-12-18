import { DATASET_BY_ID, isViewOnlyDataset } from "@/app/constants/datasets";

import type { Dataset } from "../model/dataset";

interface LayerLike {
  datasetId?: number;
  parentLayerId?: string;
  name: string;
}

/**
 * The map's active analysable dataset: the first dataset layer that is not a
 * context sub-layer and not view-only. Sub-layers are skipped so their own
 * `name` never stands in for the dataset, and view-only datasets because they
 * have no analytics endpoint. The name is the catalogue's when known, as that
 * is what sendMessage puts in ui_context.dataset_selected.
 */
export function analysableDataset(
  layers: readonly LayerLike[]
): Required<Dataset> | null {
  for (const layer of layers) {
    const id = layer.datasetId;
    if (typeof id !== "number" || layer.parentLayerId) continue;
    if (isViewOnlyDataset(id)) continue;
    const name = DATASET_BY_ID[id]?.dataset_name ?? layer.name;
    if (!name) continue;
    return { id, name };
  }
  return null;
}
