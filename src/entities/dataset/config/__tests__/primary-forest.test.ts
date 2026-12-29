import { describe, expect, it } from "vitest";

import { ORDERED_DATASET_CARDS } from "../datasets";
import { filterDatasetsByFeatureFlag } from "../../lib/filter-datasets-by-feature-flag";

describe("Primary Forests catalogue card", () => {
  it("is listed without a feature flag, as view-only", () => {
    const card = filterDatasetsByFeatureFlag(
      ORDERED_DATASET_CARDS,
      new Set()
    ).find((c) => c.dataset_id === 100);
    expect(card?.viewOnly).toBe(true);
  });
});
