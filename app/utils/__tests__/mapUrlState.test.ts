import { describe, expect, it } from "vitest";

import {
  hasLayersParam,
  hasMapUrlState,
  mapParamsOf,
  MAX_URL_ITEMS,
  parseMapSearch,
  writeMapSearch,
  type MapUrlState,
} from "@/app/utils/mapUrlState";

const FULL: MapUrlState = {
  layers: [
    {
      key: "tcl",
      params: { canopy: 30, years: [2018, 2022], within: "primary_forest" },
    },
    {
      key: "integrated-alerts",
      params: { dates: ["2025-01-01", "2025-06-30"] },
      hidden: true,
    },
  ],
  areas: [
    [{ source: "gadm", srcId: "BRA.14_1" }],
    [
      { source: "kba", srcId: "16595" },
      { source: "wdpa", srcId: "555" },
    ],
  ],
  dates: { start: "2018-01-01", end: "2022-12-31" },
  view: { latitude: -3.4, longitude: -52.1, zoom: 5.2 },
};

describe("writeMapSearch", () => {
  it("writes the grammar with readable separators", () => {
    expect(writeMapSearch("", FULL)).toBe(
      "?layers=tcl;canopy=30;years=2018-2022;within=primary_forest," +
        "integrated-alerts;dates=2025-01-01..2025-06-30;hidden" +
        "&areas=gadm:BRA.14_1,kba:16595+wdpa:555" +
        "&dates=2018-01-01..2022-12-31" +
        "&view=-3.4,-52.1,5.2" +
        "&v=1"
    );
  });

  it("keeps every parameter it does not own, in order", () => {
    const search =
      "?ff=dashboards&agent_profile=lite&utm_source=mail&utm_campaign=x&other=1";

    const written = writeMapSearch(search, { view: FULL.view });

    expect(written).toBe(
      "?ff=dashboards&agent_profile=lite&utm_source=mail&utm_campaign=x&other=1" +
        "&view=-3.4,-52.1,5.2&v=1"
    );
  });

  it("replaces the map parameters it owns and removes undefined ones", () => {
    const written = writeMapSearch(
      "?view=1,2,3&ff=x&areas=gadm:BRA&v=1&dates=2020-01-01..2020-12-31",
      { layers: [] }
    );

    expect(written).toBe("?ff=x&layers=&v=1");
  });

  it("writes nothing for an empty state", () => {
    expect(writeMapSearch("?view=1,2,3&v=1", {})).toBe("");
    expect(writeMapSearch("?ff=x&v=1", {})).toBe("?ff=x");
  });

  it("rounds the view", () => {
    const written = writeMapSearch("", {
      view: { latitude: 1.123456789, longitude: -2.987654321, zoom: 3.14159 },
    });

    expect(written).toBe("?view=1.1235,-2.9877,3.14&v=1");
  });

  it("percent-encodes values but keeps the grammar separators", () => {
    const written = writeMapSearch("", {
      areas: [[{ source: "custom", srcId: "a b,c" }]],
    });

    expect(written).toBe("?areas=custom:a%20b%2Cc&v=1");
    expect(parseMapSearch(written).state.areas).toEqual([
      [{ source: "custom", srcId: "a b,c" }],
    ]);
  });

  it("caps the number of items", () => {
    const many = Array.from({ length: MAX_URL_ITEMS + 5 }, () => ({
      key: "tcl",
      params: {},
    }));

    const parsed = parseMapSearch(writeMapSearch("", { layers: many }));

    expect(parsed.state.layers).toHaveLength(MAX_URL_ITEMS);
  });
});

describe("parseMapSearch", () => {
  it("reads back what it writes", () => {
    const parsed = parseMapSearch(writeMapSearch("?ff=x", FULL));

    expect(parsed).toEqual({ state: FULL, dropped: [] });
  });

  it("tells an empty layers parameter from a missing one", () => {
    expect(parseMapSearch("?layers=&v=1").state.layers).toEqual([]);
    expect(parseMapSearch("?v=1").state.layers).toBeUndefined();
  });

  it("drops bad items and keeps the rest", () => {
    const parsed = parseMapSearch(
      "?layers=tcl;years=2018,BAD KEY,tcl-fires;canopy=abc,lgms;sub=lulucf" +
        "&areas=gadm:BRA.1_1,nocolon,:x" +
        "&dates=2022-01-01..2018-01-01" +
        "&view=100,0,2"
    );

    expect(parsed.state).toEqual({
      layers: [{ key: "lgms", params: { sub: "lulucf" } }],
      areas: [[{ source: "gadm", srcId: "BRA.1_1" }]],
    });
    expect(parsed.dropped).toEqual([
      "view=100,0,2",
      "tcl;years=2018",
      "BAD KEY",
      "tcl-fires;canopy=abc",
      "nocolon",
      ":x",
      "dates=2022-01-01..2018-01-01",
    ]);
  });

  it("reads area sources in lower case", () => {
    expect(parseMapSearch("?areas=GADM:BRA").state.areas).toEqual([
      [{ source: "gadm", srcId: "BRA" }],
    ]);
  });
});

describe("helpers", () => {
  it("hasMapUrlState ignores a bare version", () => {
    expect(hasMapUrlState("?v=1")).toBe(false);
    expect(hasMapUrlState("?ff=x&view=1,2,3")).toBe(true);
  });

  it("hasLayersParam sees an empty layers parameter", () => {
    expect(hasLayersParam("?layers=")).toBe(true);
    expect(hasLayersParam("?areas=gadm:BRA")).toBe(false);
  });

  it("mapParamsOf keeps only the map parameters, as written", () => {
    expect(
      mapParamsOf("?prompt=hi&layers=tcl;canopy=30&ff=x&areas=a:b+c:d&v=1")
    ).toBe("layers=tcl;canopy=30&areas=a:b+c:d&v=1");
  });
});
