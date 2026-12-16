import useMapStore from "@/app/store/mapStore";
import {
  DATASET_CARD_BY_ID,
  NET_FLUX_FEATURE_FLAG,
  TREE_COVER_LOSS_DATASET_ID,
} from "@/app/constants/datasets";
import { datasetCardLayers } from "@/app/utils/datasetCardLayerContext";
import { useFeatureFlag } from "@/src/shared/lib/feature-flags/use-feature-flag";

const LGMS_NET_FLUX_DATASET_ID = 12;

/** The dataset an empty map starts with. */
export function useDefaultDatasetId(): number {
  const isNetFlux = useFeatureFlag(NET_FLUX_FEATURE_FLAG);
  // NOTE: This is super custom code for ff=net-flux. We should remove asap.
  return isNetFlux ? LGMS_NET_FLUX_DATASET_ID : TREE_COVER_LOSS_DATASET_ID;
}

/**
 * Adds the default dataset layer when the map has no layers at all. Only
 * `useMapUrlState` calls it, once per page load: the map outlives the
 * conversation, so nothing else may put a layer back.
 */
export function addDefaultLayerIfEmpty(datasetId: number): void {
  const { layers, addLayer } = useMapStore.getState();
  if (layers.length > 0) return;

  const defaultCard = DATASET_CARD_BY_ID[datasetId];
  if (!defaultCard) return;

  datasetCardLayers(defaultCard).forEach(addLayer);
}
