import { beforeEach, describe, expect, it, vi } from "vitest";

// layerManagerSlice lazily imports chatStore to fold layer changes into the
// sent context; stub it so that import can't outlive the test environment.
vi.mock("@/app/store/chatStore", () => ({
  default: { getState: () => ({ includeLayerInContext: () => {} }) },
}));

import { DATASET_IDS } from "@/app/constants/datasets";
import useMapStore from "@/app/store/mapStore";
import {
  getDefaultDatasetId,
  seedDefaultDatasetLayer,
} from "../defaultMapLayers";

const datasetIds = () =>
  useMapStore
    .getState()
    .layers.map((l) => l.datasetId)
    .filter((id) => typeof id === "number");

describe("default map layers", () => {
  beforeEach(() => {
    useMapStore.setState({ layers: [] });
  });

  it("opens on tree cover loss, or LGMS net flux under ff=net-flux", () => {
    expect(getDefaultDatasetId(false)).toBe(DATASET_IDS.treeCoverLoss);
    expect(getDefaultDatasetId(true)).toBe(12);
  });

  it("seeds the default dataset on an empty map", () => {
    seedDefaultDatasetLayer(DATASET_IDS.treeCoverLoss);
    expect(datasetIds()).toContain(DATASET_IDS.treeCoverLoss);
  });

  it("leaves a map that already shows a dataset alone", () => {
    useMapStore.setState({
      layers: [
        {
          id: "dataset-99",
          name: "Other",
          type: "raster",
          visible: true,
          datasetId: 99,
        },
      ],
    });
    seedDefaultDatasetLayer(DATASET_IDS.treeCoverLoss);
    expect(datasetIds()).toEqual([99]);
  });
});
