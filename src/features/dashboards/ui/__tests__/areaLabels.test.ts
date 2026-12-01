import { describe, expect, it } from "vitest";

import { areaTypeText, subtypeText } from "../areaLabels";

describe("areaTypeText", () => {
  it("labels GADM countries as Country", () => {
    expect(areaTypeText({ source: "gadm", subtype: "country" })).toEqual({
      key: "dashboards.picker.type.country",
    });
  });

  it("labels other GADM levels as Administrative area", () => {
    expect(areaTypeText({ source: "gadm", subtype: "state-province" })).toEqual(
      { key: "area.source.gadm" }
    );
  });

  it("labels other sources by source, in either case", () => {
    expect(areaTypeText({ source: "wdpa", subtype: "protected-area" })).toEqual(
      { key: "area.source.wdpa" }
    );
    expect(areaTypeText({ source: "KBA", subtype: "site" })).toEqual({
      key: "area.source.kba",
    });
  });

  it("spells out a source with no words of its own", () => {
    expect(areaTypeText({ source: "other", subtype: "x" })).toBe("Other");
  });
});

describe("subtypeText", () => {
  it("uses the catalog for a known subtype", () => {
    expect(subtypeText("protected-area")).toEqual({
      key: "dashboards.picker.subtype.protectedArea",
    });
  });

  it("spells out an unknown one", () => {
    expect(subtypeText("ward_level")).toBe("Ward level");
  });
});
