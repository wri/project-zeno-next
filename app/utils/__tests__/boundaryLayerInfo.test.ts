import { describe, expect, it } from "vitest";

import { BOUNDARY_LAYER_INFO } from "@/app/utils/boundaryLayerInfo";
import { selectLayerOptions } from "@/src/entities/map";

const withText = selectLayerOptions.filter(({ id }) => id !== "GADM");

describe("BOUNDARY_LAYER_INFO", () => {
  it.each(withText)("titles the $id text with the layer's name", (option) => {
    const dataset = BOUNDARY_LAYER_INFO[option.id]?.dataset;

    expect(dataset?.dataset_name).toBe(option.name);
    expect(dataset?.summary).toBeTruthy();
    expect(dataset?.description).toBeTruthy();
    expect(dataset?.citation).toBeTruthy();
  });

  it("has no text for GADM, so its layer gets no info button", () => {
    expect(BOUNDARY_LAYER_INFO.GADM).toBeUndefined();
  });
});
