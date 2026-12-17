import useMapStore from "@/app/store/mapStore";
import {
  DATASET_CARD_BY_ID,
  NET_FLUX_FEATURE_FLAG,
} from "@/app/constants/datasets";
import { datasetCardLayers } from "@/app/utils/datasetCardLayerContext";
import { getDefaultDatasetId } from "@/app/utils/defaultMapLayers";
import { useFeatureFlag } from "@/src/shared/lib/feature-flags/use-feature-flag";

/** The dataset an empty map starts with. */
export function useDefaultDatasetId(): number {
  return getDefaultDatasetId(useFeatureFlag(NET_FLUX_FEATURE_FLAG));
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
