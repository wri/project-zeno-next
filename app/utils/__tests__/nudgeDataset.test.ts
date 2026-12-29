import { describe, it, expect, beforeEach, vi } from "vitest";

const addLayer = vi.fn();
const removeDatasetLayers = vi.fn();

vi.mock("@/app/store/mapStore", () => ({
  default: {
    getState: () => ({ addLayer, removeDatasetLayers }),
  },
}));

vi.mock("@/src/entities/dataset/config/datasets", () => ({
  DATASET_BY_ID: {
    4: {
      dataset_id: 4,
      dataset_name: "Tree cover loss",
      tile_url: "https://example.com/tcl/{z}/{x}/{y}.png",
      context_layer: null,
      threshold: 30,
    },
  },
}));

vi.mock("@/app/utils/datasetLayerContext", () => ({
  datasetMapLayers: vi.fn(() => [
    { id: "dataset-4", datasetId: 4, name: "Tree cover loss" },
  ]),
}));

import {
  addSuggestedDatasetToMap,
  datasetChoiceEntry,
  isSuggestedDataset,
  recommendedOptionIndex,
} from "../nudgeDataset";
import { datasetMapLayers } from "@/app/utils/datasetLayerContext";
import type { Nudge } from "@/src/entities/chat";

const validEntry = {
  dataset_id: 4,
  dataset_name: "Tree cover loss",
  reason: "Historical annual tree cover loss.",
};

describe("isSuggestedDataset", () => {
  it("accepts a well-formed dataset entry", () => {
    expect(isSuggestedDataset(validEntry)).toBe(true);
  });

  it.each([
    [null],
    ["Tree cover loss"],
    [{ dataset_name: "Tree cover loss" }], // missing dataset_id
    [{ dataset_id: "4", dataset_name: "Tree cover loss" }], // wrong type
    [{ dataset_id: 4 }], // missing dataset_name
  ])("rejects malformed entry %j", (entry) => {
    expect(isSuggestedDataset(entry)).toBe(false);
  });
});

describe("datasetChoiceEntry", () => {
  const nudge: Nudge = {
    type: "dataset_choice",
    options: ["Tree cover loss", "Integrated alerts"],
    data: [validEntry, { bad: true }],
  };

  it("returns the aligned entry for a valid dataset_choice option", () => {
    expect(datasetChoiceEntry(nudge, 0)).toEqual(validEntry);
  });

  it("returns null for a malformed entry at that index", () => {
    expect(datasetChoiceEntry(nudge, 1)).toBeNull();
  });

  it("returns null when data is absent or shorter than options", () => {
    expect(
      datasetChoiceEntry({ type: "dataset_choice", options: ["A"] }, 0)
    ).toBeNull();
    expect(
      datasetChoiceEntry(
        { type: "dataset_choice", options: ["A", "B"], data: [validEntry] },
        1
      )
    ).toBeNull();
  });

  it("returns null for non-dataset_choice nudges even with data", () => {
    expect(
      datasetChoiceEntry(
        { type: "aoi_choice", options: ["A"], data: [validEntry] },
        0
      )
    ).toBeNull();
  });
});

describe("recommendedOptionIndex", () => {
  it("defaults to the top-ranked index 0", () => {
    expect(
      recommendedOptionIndex({
        type: "dataset_choice",
        options: ["A", "B"],
        data: [validEntry, validEntry],
      })
    ).toBe(0);
  });

  it("defaults to 0 when there is no data at all", () => {
    expect(
      recommendedOptionIndex({ type: "aoi_choice", options: ["A", "B"] })
    ).toBe(0);
  });

  it("honors a legacy recommended flag on a non-first entry", () => {
    // Pre-migration threads flag the recommendation explicitly; the parser
    // preserves the flag on synthesized dataset_choice data entries.
    expect(
      recommendedOptionIndex({
        type: "dataset_choice",
        options: ["A", "B"],
        data: [validEntry, { ...validEntry, recommended: true }],
      })
    ).toBe(1);
  });

  it("ignores non-boolean-true recommended values", () => {
    expect(
      recommendedOptionIndex({
        type: "dataset_choice",
        options: ["A", "B"],
        data: [
          { ...validEntry, recommended: "yes" },
          { ...validEntry, recommended: false },
        ],
      })
    ).toBe(0);
  });
});

describe("addSuggestedDatasetToMap", () => {
  beforeEach(() => {
    addLayer.mockClear();
    removeDatasetLayers.mockClear();
    vi.mocked(datasetMapLayers).mockClear();
  });

  it("replaces existing dataset layers and adds the picked dataset's layers", () => {
    addSuggestedDatasetToMap(validEntry);

    expect(removeDatasetLayers).toHaveBeenCalledTimes(1);
    expect(removeDatasetLayers).toHaveBeenCalledWith();
    expect(removeDatasetLayers.mock.invocationCallOrder[0]).toBeLessThan(
      addLayer.mock.invocationCallOrder[0]
    );
    expect(addLayer).toHaveBeenCalledTimes(1);
    expect(addLayer.mock.calls[0][0]).toMatchObject({ id: "dataset-4" });
    expect(datasetMapLayers).toHaveBeenCalledTimes(1);
  });

  it("adds every layer the builder returns", () => {
    vi.mocked(datasetMapLayers).mockReturnValueOnce([
      { id: "dataset-4", datasetId: 4 },
      { id: "dataset-4-extra", datasetId: 4 },
    ] as never);

    addSuggestedDatasetToMap(validEntry);

    expect(addLayer.mock.calls.map((c) => c[0].id)).toEqual([
      "dataset-4",
      "dataset-4-extra",
    ]);
  });

  it("merges the nudge entry's overrides onto the local dataset metadata", () => {
    addSuggestedDatasetToMap({
      ...validEntry,
      context_layer: "primary_forest",
      start_date: "2010-01-01",
      end_date: "2020-12-31",
      parameters: [{ name: "canopy_cover", values: [75] }],
    });

    expect(datasetMapLayers).toHaveBeenCalledTimes(1);
    expect(datasetMapLayers).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset_id: 4,
        dataset_name: "Tree cover loss",
        tile_url: "https://example.com/tcl/{z}/{x}/{y}.png",
        context_layer: "primary_forest",
        start_date: "2010-01-01",
        end_date: "2020-12-31",
        parameters: [{ name: "canopy_cover", values: [75] }],
      })
    );
  });

  it("keeps the local metadata when the entry has no overrides", () => {
    addSuggestedDatasetToMap(validEntry);

    expect(datasetMapLayers).toHaveBeenCalledWith(
      expect.objectContaining({ context_layer: null, threshold: 30 })
    );
  });

  it("no-ops for a dataset id with no local metadata", () => {
    addSuggestedDatasetToMap({ dataset_id: 999, dataset_name: "Unknown" });

    expect(removeDatasetLayers).not.toHaveBeenCalled();
    expect(addLayer).not.toHaveBeenCalled();
  });
});
