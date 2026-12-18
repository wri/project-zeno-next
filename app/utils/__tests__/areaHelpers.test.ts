import { describe, expect, it } from "vitest";

import { boundaryLayerId, toAreaSelection } from "../areaHelpers";

describe("boundaryLayerId", () => {
  it("maps every backend concession source to its layer", () => {
    expect(boundaryLayerId("oil_palm")).toBe("OIL_PALM");
    expect(boundaryLayerId("rspo_oil_palm")).toBe("RSPO_OIL_PALM");
    expect(boundaryLayerId("logging")).toBe("LOGGING");
    expect(boundaryLayerId("mining")).toBe("MINING");
    expect(boundaryLayerId("wood_fiber")).toBe("WOOD_FIBER");
  });

  it("matches ids that are not all upper case", () => {
    expect(boundaryLayerId("landmark")).toBe("LandMark");
  });

  it("resolves a layer id to itself", () => {
    expect(boundaryLayerId("OIL_PALM")).toBe("OIL_PALM");
  });

  it("returns undefined for an unknown source", () => {
    expect(boundaryLayerId("soy")).toBeUndefined();
  });
});

const metadata = {
  layer_id_mapping: { gadm: "gadm_id" },
  gadm_subtype_mapping: { GID_0: "country", GID_2: "municipality" },
};

describe("toAreaSelection (GADM)", () => {
  it("builds a country-level selection", () => {
    const selection = toAreaSelection(
      "GADM",
      { adm_level: 0, name_0: "Brazil", gid_0: "BRA" },
      metadata
    );

    expect(selection).toEqual({
      name: "Brazil",
      source: "gadm",
      srcId: "BRA",
      subtype: "country",
    });
  });

  it("composes nested admin names and uses the level's gid + subtype", () => {
    const selection = toAreaSelection(
      "GADM",
      {
        adm_level: 2,
        name_0: "Brazil",
        name_1: "São Paulo",
        name_2: "Campinas",
        gid_2: "BRA.25.52_1",
      },
      metadata
    );

    expect(selection).toEqual({
      name: "Campinas, São Paulo, Brazil",
      source: "gadm",
      srcId: "BRA.25.52_1",
      subtype: "municipality",
    });
  });
});
