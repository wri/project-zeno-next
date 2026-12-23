import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/src/shared/api/api-client";
import { DATASET_CARDS } from "@/app/constants/datasets";
import { selectDatasetCardLayer } from "@/app/utils/datasetCardLayerContext";
import { datasetMapLayers } from "@/app/utils/datasetLayerContext";
import {
  isUrlLayer,
  layerRefFromCard,
  layersFromResolved,
  resolveLayerRefs,
  type ResolvedLayer,
} from "@/app/utils/layerRefs";
import type { DatasetInfo } from "@/src/entities/dataset";

const TCL: ResolvedLayer = {
  key: "tcl",
  resolved: true,
  name: "Tree cover loss",
  dataset_id: 4,
  params: { years: [2018, 2022], canopy: 30, within: "primary_forest" },
  defaults: { years: [2001, 2025], canopy: 30 },
  start_date: "2018-01-01",
  end_date: "2022-12-31",
  layers: [{ name: "Tree cover loss", tile_url: "https://t/tcl.png?y" }],
  context_layer: { name: "primary_forest", tile_url: "https://t/pf.png" },
  canopy_overlay: { name: "canopy_cover", tile_url: "https://t/tcd.png" },
};

const PF_URL =
  "https://tiles.globalforestwatch.org/umd_regional_primary_forest_2001/v201901/uint16/{z}/{x}/{y}.png";

describe("layerRefFromCard", () => {
  it("gives every catalog card its own key", () => {
    const keys = DATASET_CARDS.map((card) => card.layerKey);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("takes the card's years and canopy where the layer takes them", () => {
    expect(
      layerRefFromCard({
        dataset_id: 4,
        layerKey: "tcl",
        threshold: 30,
        defaultStartYear: 2001,
        defaultEndYear: 2025,
      })
    ).toEqual({ key: "tcl", params: { years: [2001, 2025], canopy: 30 } });
  });

  it("leaves out parameters the layer does not take", () => {
    expect(
      layerRefFromCard({
        dataset_id: 12,
        layerKey: "lgms",
        threshold: 30,
        defaultStartYear: 2016,
        defaultEndYear: 2024,
      })
    ).toEqual({ key: "lgms", params: {} });
  });

  it("names the chosen LGMS sub-layer", () => {
    expect(
      layerRefFromCard({ dataset_id: 12, layerKey: "lgms" }, "lulucf")
    ).toEqual({
      key: "lgms",
      params: { sub: "lulucf" },
    });
  });
});

describe("layersFromResolved", () => {
  it("builds the primary layer with the reference, then its context layer", () => {
    const layers = layersFromResolved(TCL);

    expect(layers.map((l) => [l.id, l.tileUrl, l.parentLayerId])).toEqual([
      ["dataset-4", "https://t/tcl.png?y", undefined],
      ["dataset-4-ctx-primary_forest", expect.any(String), "dataset-4"],
    ]);
    expect(layers[0]).toMatchObject({
      layerRef: { key: "tcl", params: TCL.params },
      parameters: { canopy_cover: 30 },
      startDate: "2018-01-01",
      endDate: "2022-12-31",
    });
    expect(layers.filter(isUrlLayer)).toHaveLength(1);
    expect(isUrlLayer(layers[1])).toBe(false);
  });

  it("shows no canopy chip within natural forest", () => {
    const [primary] = layersFromResolved({
      ...TCL,
      params: { ...TCL.params, within: "natural_forest", canopy: 10 },
      context_layer: { name: "natural_forest", tile_url: "https://t/nf.png" },
    });

    expect(primary.parameters).toBeUndefined();
  });

  it("patches a raster Primary Forests context layer like an agent pick", () => {
    const [, context] = layersFromResolved({
      ...TCL,
      context_layer: { name: "primary_forest", tile_url: PF_URL },
    });
    const [, picked] = datasetMapLayers({
      dataset_id: 4,
      dataset_name: "Tree cover loss",
      tile_url: "https://t/tcl.png?y",
      context_layer: "primary_forest",
      context_layers: [{ name: "primary_forest", tile_url: PF_URL }],
    } as DatasetInfo);

    expect(context.tileUrl).toMatch(/^pf:\/\//);
    expect(context.tileUrl).toBe(picked.tileUrl);
  });

  it.each(DATASET_CARDS.find((c) => c.layerKey === "lgms")!.layers!)(
    "restores the LGMS sub-layer $name under the id its catalog row has",
    ({ name }) => {
      const card = DATASET_CARDS.find((c) => c.layerKey === "lgms")!;
      const [fromCatalog] = selectDatasetCardLayer(card, name);

      // The resolver returns only the chosen sub-layer.
      const [restored] = layersFromResolved({
        ...TCL,
        key: "lgms",
        dataset_id: card.dataset_id,
        params: { sub: name },
        layers: [{ name, tile_url: `https://t/${name}.png` }],
        context_layer: null,
      });

      expect(restored.id).toBe(fromCatalog.id);
      expect(restored.name).toBe(name);
    }
  );

  it("gives a view layer its frontend dataset id", () => {
    const [primary] = layersFromResolved({
      ...TCL,
      key: "intact-forest",
      dataset_id: null,
      name: "Intact Forest Landscapes",
      params: {},
      context_layer: null,
    });

    expect(primary.datasetId).toBe(101);
  });
});

describe("resolveLayerRefs", () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it("posts the references and returns the results in order", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      ok: true,
      json: async () => ({ layers: [TCL] }),
    } as Response);

    const results = await resolveLayerRefs([
      { key: "tcl", params: { canopy: 30 } },
    ]);

    expect(results).toEqual([TCL]);
    const [path, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(path).toBe("/api/layers/resolve");
    expect(JSON.parse(String(init?.body))).toEqual({
      layers: [{ key: "tcl", params: { canopy: 30 } }],
    });
  });

  it("makes no request for no references", async () => {
    expect(await resolveLayerRefs([])).toEqual([]);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("throws on a failed request", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      ok: false,
      status: 502,
      statusText: "Bad Gateway",
    } as Response);

    await expect(
      resolveLayerRefs([{ key: "tcl", params: {} }])
    ).rejects.toThrow("502");
  });
});

describe("agent picks", () => {
  it("put the stream's layer_ref on the primary layer", () => {
    const dataset = {
      dataset_id: 4,
      dataset_name: "Tree cover loss",
      tile_url: "https://t/tcl.png",
      layer_ref: { key: "tcl", params: { canopy: 50, years: [2010, 2012] } },
    } as DatasetInfo;

    const [primary] = datasetMapLayers(dataset);

    expect(primary.layerRef).toEqual(dataset.layer_ref);
  });
});
