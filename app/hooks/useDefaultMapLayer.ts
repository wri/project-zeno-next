import useMapStore from "@/app/store/mapStore";
import {
  DATASET_CARDS,
  NET_FLUX_FEATURE_FLAG,
  TREE_COVER_LOSS_DATASET_ID,
} from "@/app/constants/datasets";
import { getLayerContextFromDatasetCard } from "@/app/utils/datasetCardLayerContext";
import { buildDatasetLayers } from "@/app/utils/datasetLayerContext";
import { useFeatureFlag } from "@/src/shared/lib/feature-flags/use-feature-flag";

const LGMS_NET_FLUX_DATASET_ID = 12;

/** The dataset an empty map starts with. */
export function useDefaultDatasetId(): number {
  const isNetFlux = useFeatureFlag(NET_FLUX_FEATURE_FLAG);
  // NOTE: This is super custom code for ff=net-flux. We should remove asap.
  return isNetFlux ? LGMS_NET_FLUX_DATASET_ID : TREE_COVER_LOSS_DATASET_ID;
}

/**
 * Adds the default dataset layer when the map has no layers at all: a first
 * visit or a reload. A map with layers is left as it is, whatever the
 * conversation, because the map outlives the conversation.
 */
export function addDefaultLayerIfEmpty(datasetId: number): void {
  const { layers, addLayer } = useMapStore.getState();
  if (layers.length > 0) return;

  const defaultCard = DATASET_CARDS.find(
    (card) => card.dataset_id === datasetId
  );
  if (!defaultCard) return;

  buildDatasetLayers(getLayerContextFromDatasetCard(defaultCard)).forEach(
    addLayer
  );
}
