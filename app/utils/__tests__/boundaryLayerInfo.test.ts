import { describe, expect, it } from "vitest";

import { BOUNDARY_LAYER_INFO } from "@/app/utils/boundaryLayerInfo";
import { CONCESSION_STYLES, selectLayerOptions } from "@/src/entities/map";

const withText = selectLayerOptions.filter(({ id }) => id !== "GADM");

const concessions = selectLayerOptions.flatMap(({ id }) => {
  const style = CONCESSION_STYLES[id];
  return style ? [{ id, countries: style.countries }] : [];
});

describe("BOUNDARY_LAYER_INFO", () => {
  it.each(withText)("titles the $id text with the layer's name", (option) => {
    const dataset = BOUNDARY_LAYER_INFO[option.id]?.dataset;

    expect(dataset?.dataset_name).toBe(option.name);
  });

  it("has no text for GADM, so its layer gets no info button", () => {
    expect(BOUNDARY_LAYER_INFO.GADM).toBeUndefined();
  });

  it.each(concessions)(
    "gives the $id modal the same country count as the legend's list",
    ({ id, countries }) => {
      expect(BOUNDARY_LAYER_INFO[id]?.dataset.geographic_coverage).toBe(
        `${countries.length} countries`
      );
    }
  );
});
