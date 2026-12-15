import { describe, expect, it } from "vitest";

import {
  mapWidgetLayer,
  mapWidgetViewportBbox,
  withTileDates,
  withTileParam,
  type MapWidgetLayer,
} from "../mapWidgets";

const datasetConfig = (overrides: Record<string, unknown> = {}) => ({
  default_view: "map",
  dataset: {
    dataset_id: 4,
    dataset_name: "Tree cover loss",
    tile_url: "https://tiles.example.org/tcl/{z}/{x}/{y}.png?tcd=30",
    context_layer: null,
    context_layers: [],
    ...overrides,
  },
});

describe("mapWidgetLayer — dataset configs", () => {
  it("parses a dataset config into a renderable layer", () => {
    const layer = mapWidgetLayer(datasetConfig());
    expect(layer).toEqual({
      kind: "dataset",
      title: "Tree cover loss",
      tileUrl: "https://tiles.example.org/tcl/{z}/{x}/{y}.png?tcd=30",
      datasetId: 4,
      parameters: { canopy_cover: 30 },
    });
  });

  it("prefers the config.title override for the card header", () => {
    const layer = mapWidgetLayer({
      ...datasetConfig(),
      title: "Loss over Paraná",
    });
    expect(layer?.title).toBe("Loss over Paraná");
  });

  it("resolves the active context layer's tiles by name", () => {
    const layer = mapWidgetLayer(
      datasetConfig({
        context_layer: "driver",
        context_layers: [
          { name: "other", tile_url: "https://tiles.example.org/other" },
          { name: "driver", tile_url: "https://tiles.example.org/driver" },
        ],
      })
    );
    expect(layer?.context).toEqual({
      tileUrl: "https://tiles.example.org/driver",
      name: "driver",
    });
  });

  it.each(["natural_lands", "natural_forest"])(
    "draws the backend's %s tiles as sent",
    (name) => {
      // The backend styles each SBTN filter itself (PZB-1515).
      const layer = mapWidgetLayer(
        datasetConfig({
          context_layer: name,
          context_layers: [{ name, tile_url: "/raster/natural-lands.png" }],
        })
      );
      expect(layer?.context).toEqual({
        tileUrl: "/raster/natural-lands.png",
        name,
      });
    }
  );

  it("omits the context layer when the active name has no entry", () => {
    const layer = mapWidgetLayer(
      datasetConfig({ context_layer: "driver", context_layers: [] })
    );
    expect(layer?.context).toBeUndefined();
  });

  it("reduces config parameters to a first-value record for the legend", () => {
    const layer = mapWidgetLayer(
      datasetConfig({
        parameters: [
          { name: "canopy_cover", values: [30] },
          { name: "empty", values: [] },
          { name: 42, values: [1] },
          "junk",
        ],
      })
    );
    expect(layer?.parameters).toEqual({ canopy_cover: 30 });
  });

  it("falls back to the card's default canopy threshold when the config has none", () => {
    for (const parameters of [undefined, [], null]) {
      expect(mapWidgetLayer(datasetConfig({ parameters }))?.parameters).toEqual(
        { canopy_cover: 30 }
      );
    }
  });

  it("omits parameters for a dataset with no default threshold", () => {
    expect(
      mapWidgetLayer(datasetConfig({ dataset_id: 999 }))?.parameters
    ).toBeUndefined();
  });

  it("shows no canopy under natural forest, whose analysis ignores it", () => {
    const natural = (overrides: Record<string, unknown>) =>
      mapWidgetLayer(
        datasetConfig({
          context_layer: "natural_forest",
          context_layers: [
            { name: "natural_forest", tile_url: "/raster/natural-lands.png" },
          ],
          ...overrides,
        })
      )?.parameters;
    // Neither the card's default nor the config's own threshold.
    expect(natural({})).toBeUndefined();
    expect(
      natural({ parameters: [{ name: "canopy_cover", values: [30] }] })
    ).toBeUndefined();
    // Other parameters still show.
    expect(
      natural({
        parameters: [
          { name: "canopy_cover", values: [30] },
          { name: "other", values: ["x"] },
        ],
      })
    ).toEqual({ other: "x" });
    // The rule follows the selection, even when the sub-layer can't be drawn.
    expect(natural({ context_layers: [] })).toBeUndefined();
  });

  it("carries the config's date range for the legend chip", () => {
    const layer = mapWidgetLayer(
      datasetConfig({ start_date: "2024-01-01", end_date: "2024-12-31" })
    );
    expect(layer?.startDate).toBe("2024-01-01");
    expect(layer?.endDate).toBe("2024-12-31");
  });

  it("routes primary-forest tiles through the pf:// protocol", () => {
    const layer = mapWidgetLayer(
      datasetConfig({
        tile_url:
          "https://tiles.example.org/umd_regional_primary_forest/{z}/{x}/{y}.png",
      })
    );
    expect(layer?.tileUrl).toMatch(/^pf:\/\//);
  });

  it("returns null when the dataset has no tile_url", () => {
    expect(mapWidgetLayer(datasetConfig({ tile_url: "" }))).toBeNull();
  });
});

describe("mapWidgetLayer — imagery configs", () => {
  it("parses an imagery config with a date-stamped fallback title", () => {
    const layer = mapWidgetLayer({
      imagery: {
        tile_url: "https://tiles.example.org/mosaic/{z}/{x}/{y}.png?url=abc",
        target_date: "2024-06-01",
      },
    });
    expect(layer).toMatchObject({
      kind: "imagery",
      title: "Sentinel-2 imagery, 2024-06-01",
      tileUrl: "https://tiles.example.org/mosaic/{z}/{x}/{y}.png?url=abc",
    });
    // The snapshot the imagery legend reads.
    expect(layer?.imagery).toMatchObject({
      provider: "sentinel-2",
      targetDate: "2024-06-01",
      aoiNames: [],
    });
  });

  it("still gives a tiler layer for a config saved before #839 with only a tile_url", () => {
    const layer = mapWidgetLayer({
      imagery: { tile_url: "https://tiles.example.org/mosaic/{z}/{x}/{y}.png" },
    });
    expect(layer).toMatchObject({
      kind: "imagery",
      tileUrl: "https://tiles.example.org/mosaic/{z}/{x}/{y}.png",
    });
    expect(layer?.sentinel2).toBeUndefined();
    expect(layer?.imagery).toEqual({
      provider: "sentinel-2",
      mosaicId: "",
      itemCount: undefined,
      startDate: undefined,
      endDate: undefined,
      meanCloudCover: undefined,
      targetDate: undefined,
      windowDays: undefined,
      maxCloudCover: undefined,
      aoiNames: [],
    });
  });

  it("drops explicit nulls from a saved config's imagery", () => {
    const layer = mapWidgetLayer({
      imagery: {
        provider: "planet",
        tile_url: "https://planet.example.org/{z}/{x}/{y}.png",
        mosaic_id: "planet:2026-07",
        target_date: null,
        window_days: null,
        max_cloud_cover: null,
        start_date: "2026-07-01",
        end_date: "2026-07-31",
        aoi_names: ["Tabatinga"],
      },
    });
    expect(layer?.imagery).toEqual({
      provider: "planet",
      mosaicId: "planet:2026-07",
      itemCount: undefined,
      startDate: "2026-07-01",
      endDate: "2026-07-31",
      meanCloudCover: undefined,
      targetDate: undefined,
      windowDays: undefined,
      maxCloudCover: undefined,
      aoiNames: ["Tabatinga"],
    });
    expect(Object.values(layer!.imagery!)).not.toContain(null);
  });

  it("falls back to a generic title without a target_date", () => {
    const layer = mapWidgetLayer({
      imagery: { tile_url: "https://tiles.example.org/mosaic" },
    });
    expect(layer?.title).toBe("Sentinel-2 imagery");
  });

  it("returns null when neither dataset nor imagery is present", () => {
    expect(mapWidgetLayer({ default_view: "map" })).toBeNull();
  });
});

describe("mapWidgetViewportBbox", () => {
  it("returns the override bbox when well-formed", () => {
    expect(
      mapWidgetViewportBbox({ viewport: { bbox: [-54, -27, -48, -22] } })
    ).toEqual([-54, -27, -48, -22]);
  });

  it("returns undefined for absent or malformed viewports", () => {
    expect(mapWidgetViewportBbox({})).toBeUndefined();
    expect(mapWidgetViewportBbox({ viewport: { zoom: 4 } })).toBeUndefined();
    expect(
      mapWidgetViewportBbox({ viewport: { bbox: [-54, -27, -48] } })
    ).toBeUndefined();
    expect(
      mapWidgetViewportBbox({ viewport: { bbox: [-54, -27, -48, "x"] } })
    ).toBeUndefined();
  });
});

describe("withTileParam", () => {
  const TILES = "https://tiles.example.org/fires/{z}/{x}/{y}.png";

  it("appends a parameter, after any query the URL has, keeping the placeholders", () => {
    expect(withTileParam(TILES, "high_confidence_only", "true")).toBe(
      `${TILES}?high_confidence_only=true`
    );
    expect(
      withTileParam(
        `${TILES}?start_date=2026-12-01`,
        "high_confidence_only",
        "true"
      )
    ).toBe(`${TILES}?start_date=2026-12-01&high_confidence_only=true`);
  });

  it("replaces a parameter in place", () => {
    expect(
      withTileParam(
        `${TILES}?high_confidence_only=false&end_date=2026-12-13`,
        "high_confidence_only",
        "true"
      )
    ).toBe(`${TILES}?high_confidence_only=true&end_date=2026-12-13`);
  });
});

describe("withTileDates", () => {
  const ALERTS_TILE_URL =
    "https://tiles.globalforestwatch.org/gfw_integrated_dist_alerts/latest/dynamic/{z}/{x}/{y}.png?render_type=true_color&start_date=2026-09-17&end_date=2026-10-16";
  const layer: MapWidgetLayer = {
    kind: "dataset",
    title: "Integrated alerts",
    tileUrl: ALERTS_TILE_URL,
    datasetId: 11,
    startDate: "2026-09-17",
    endDate: "2026-10-16",
  };
  const range = { start: "2026-10-04", end: "2026-10-10" };

  it("rewrites the snapshot's date parameters and the legend dates", () => {
    const dated = withTileDates(layer, range);
    expect(dated.tileUrl).toBe(
      "https://tiles.globalforestwatch.org/gfw_integrated_dist_alerts/latest/dynamic/{z}/{x}/{y}.png?render_type=true_color&start_date=2026-10-04&end_date=2026-10-10"
    );
    expect(dated.startDate).toBe("2026-10-04");
    expect(dated.endDate).toBe("2026-10-10");
    // The input is not mutated.
    expect(layer.tileUrl).toBe(ALERTS_TILE_URL);
  });

  it("is idempotent", () => {
    const once = withTileDates(layer, range);
    expect(withTileDates(once, range)).toEqual(once);
  });

  it("appends the parameters when the snapshot's URL lacks them", () => {
    const bare = {
      ...layer,
      tileUrl:
        "https://tiles.example.org/alerts/{z}/{x}/{y}.png?render_type=true_color",
    };
    expect(withTileDates(bare, range).tileUrl).toBe(
      "https://tiles.example.org/alerts/{z}/{x}/{y}.png?render_type=true_color&start_date=2026-10-04&end_date=2026-10-10"
    );
    const noQuery = {
      ...layer,
      tileUrl: "https://tiles.example.org/alerts/{z}/{x}/{y}.png",
    };
    expect(withTileDates(noQuery, range).tileUrl).toBe(
      "https://tiles.example.org/alerts/{z}/{x}/{y}.png?start_date=2026-10-04&end_date=2026-10-10"
    );
  });

  it("leaves the context sub-layer and the primary-forest protocol alone", () => {
    const withContext = {
      ...layer,
      tileUrl: `pf://${ALERTS_TILE_URL}`,
      context: {
        tileUrl: "https://tiles.example.org/natural-lands/{z}/{x}/{y}.png",
        name: "natural_lands",
      },
    };
    const dated = withTileDates(withContext, range);
    expect(dated.tileUrl.startsWith("pf://https://")).toBe(true);
    expect(dated.tileUrl).toContain("start_date=2026-10-04");
    expect(dated.context).toEqual(withContext.context);
  });
});

describe("mapWidgetLayer: client-rendered imagery", () => {
  // A recipe token (gadm PER.11.3_1 + kba, 2026-06-15, ±30 days, <50%).
  const TOKEN =
    "eyJhIjpbWyJnYWRtIiwiUEVSLjExLjNfMSJdLFsia2JhIiwiUGFjYXlhLVNhbWlyaWEgXHUwMGU5Il1dLCJjIjo1MCwiZCI6IjIwMjYtMDYtMTUiLCJuIjo1MCwidyI6MzB9";

  it("decodes the request from the recipe token, with no tile URL", () => {
    const layer = mapWidgetLayer({
      imagery: {
        provider: "sentinel-2",
        mosaic_id: TOKEN,
        target_date: "2026-06-15",
        aoi_names: ["Paracas", "Pacaya-Samiria"],
      },
    });
    expect(layer).toMatchObject({
      kind: "imagery",
      title: "Sentinel-2 imagery, 2026-06-15",
      tileUrl: "",
      sentinel2: {
        aois: [
          { source: "gadm", srcId: "PER.11.3_1" },
          { source: "kba", srcId: "Pacaya-Samiria é" },
        ],
        aoiNames: ["Paracas", "Pacaya-Samiria"],
        targetDate: "2026-06-15",
        windowDays: 30,
        maxCloudCover: 50,
      },
    });
  });

  it("is null when the token is not a recipe and there are no tiles", () => {
    expect(mapWidgetLayer({ imagery: { mosaic_id: "abc" } })).toBeNull();
  });

  it("renders a legacy widget with a server mosaic in the browser", () => {
    const layer = mapWidgetLayer({
      imagery: {
        tile_url: "https://tiles.example.org/mosaic/{z}/{x}/{y}",
        mosaic_id: TOKEN,
        target_date: "2026-06-15",
      },
    });
    expect(layer?.tileUrl).toBe("");
    expect(layer?.sentinel2?.windowDays).toBe(30);
  });

  it("gives browser-rendered imagery no min zoom, even a saved one", () => {
    // A legacy widget saved its server mosaic's min zoom; the browser
    // draws the scenes at every zoom.
    const layer = mapWidgetLayer({
      imagery: { provider: "sentinel-2", mosaic_id: TOKEN, min_zoom: 8 },
    });
    expect(layer?.minZoom).toBeUndefined();
  });

  it("carries a tile imagery's saved min zoom, ignoring a missing one", () => {
    const config = (min_zoom: unknown) => ({
      imagery: {
        provider: "planet",
        tile_url: "https://tiles.example.org/planet/{z}/{x}/{y}.png",
        mosaic_id: "planet:2026-07",
        min_zoom,
      },
    });
    expect(mapWidgetLayer(config(10))?.minZoom).toBe(10);
    expect(mapWidgetLayer(config(null))?.minZoom).toBeUndefined();
  });

  it("treats an unknown provider as Sentinel-2 on its tile URL", () => {
    const layer = mapWidgetLayer({
      imagery: {
        provider: "landsat",
        tile_url: "https://tiles.example.org/{z}/{x}/{y}.png",
        mosaic_id: "abc",
      },
    });
    expect(layer?.tileUrl).toBe("https://tiles.example.org/{z}/{x}/{y}.png");
    expect(layer?.sentinel2).toBeUndefined();
    expect(layer?.imagery?.provider).toBe("sentinel-2");
  });

  it("keeps Planet on its tile URL", () => {
    const layer = mapWidgetLayer({
      imagery: {
        provider: "planet",
        tile_url: "https://planet.example.org/{z}/{x}/{y}.png",
        mosaic_id: "planet:2026-08",
      },
    });
    expect(layer?.tileUrl).toBe("https://planet.example.org/{z}/{x}/{y}.png");
    expect(layer?.sentinel2).toBeUndefined();
  });
});
