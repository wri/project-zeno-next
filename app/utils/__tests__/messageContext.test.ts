import { describe, expect, it } from "vitest";

import { DATASET_BY_ID, DATASET_IDS } from "@/app/constants/datasets";
import { i18n } from "@/src/shared/lib/i18n";
import type { GeoJsonEntry, Layer } from "@/app/store/layerManagerSlice";
import {
  aoiContextKey,
  deriveContext,
  diffUiContext,
  emptyContextKeys,
  humanLineContext,
  unknownContextKeys,
} from "@/app/utils/messageContext";

const datasetId = Number(Object.keys(DATASET_BY_ID)[0]);

const aiAreaLayer: Layer = {
  id: "area-ai",
  name: "Pará, Brazil",
  type: "geojson",
  visible: true,
  featureRefs: [{ name: "Pará, Brazil", source: "gadm" }],
  aoiSelection: {
    name: "Pará, Brazil",
    aois: [
      {
        name: "Pará, Brazil",
        src_id: "BRA.14_1",
        source: "gadm",
        subtype: "state-province",
      },
    ],
  },
};

const manualGadmLayer: Layer = {
  id: "area-manual",
  name: "Lebanon",
  type: "geojson",
  visible: true,
  featureRefs: [{ name: "Lebanon", source: "GADM" }],
};

const manualGadmRegistry: GeoJsonEntry[] = [
  {
    ref: { name: "Lebanon", source: "GADM" },
    data: { type: "FeatureCollection", features: [] },
    srcId: "LBN",
    subtype: "country",
  },
];

const datasetMainLayer: Layer = {
  id: "ds-main",
  name: "Tree cover loss",
  type: "raster",
  visible: true,
  datasetId,
};

describe("deriveContext", () => {
  it("reads aoi_selected straight from an AI/global layer's aoiSelection", () => {
    const { uiContext, keys, snapshot } = deriveContext(
      [aiAreaLayer],
      [],
      null
    );

    expect(uiContext.aoi_selected).toEqual({
      aoi: {
        name: "Pará, Brazil",
        gadm_id: undefined,
        src_id: "BRA.14_1",
        subtype: "state-province",
        source: "gadm",
      },
      aoi_name: "Pará, Brazil",
      subtype: "state-province",
    });
    expect(keys.aoi).toBe("Pará, Brazil|gadm:BRA.14_1");
    expect(snapshot.areas).toEqual(["Pará, Brazil"]);
  });

  it("reconstructs a manual GADM area from the registry (gadm_id + lowercased source)", () => {
    const { uiContext } = deriveContext(
      [manualGadmLayer],
      manualGadmRegistry,
      null
    );

    expect(uiContext.aoi_selected).toEqual({
      aoi: {
        name: "Lebanon",
        gadm_id: "LBN",
        src_id: "LBN",
        subtype: "country",
        source: "gadm",
      },
      aoi_name: "Lebanon",
      subtype: "country",
    });
  });

  it("keys two manual areas that share a name apart by their id", () => {
    // Unnamed concession parcels share one label; switching between them
    // must still re-announce the area, or the agent keeps the first one.
    const name = "Mining concession, IDN";
    const parcel = (srcId: string) =>
      deriveContext(
        [
          {
            id: name,
            name,
            type: "geojson",
            visible: true,
            featureRefs: [{ name, source: "MINING" }],
          },
        ],
        [
          {
            ref: { name, source: "MINING" },
            data: { type: "FeatureCollection", features: [] },
            srcId,
            subtype: "mining-concession",
          },
        ],
        null
      );
    const first = parcel("101");
    const second = parcel("102");

    expect(first.keys.aoi).toBe(`${name}|mining:101`);
    expect(second.keys.aoi).not.toBe(first.keys.aoi);
    expect(
      diffUiContext(second.uiContext, second.keys, first.keys).aoi_selected
    ).toBeDefined();
  });

  it("forwards a replayed map pick's display_name to the backend", () => {
    const label = "PT. UNI SERAYA, PT. UNI SERAYA";
    const stored = "PT. UNI SERAYA, Oil palm concession, IDN";
    const { uiContext, keys } = deriveContext(
      [
        {
          id: label,
          name: label,
          type: "geojson",
          visible: true,
          featureRefs: [{ name: stored, source: "oil_palm" }],
          aoiSelection: {
            name: label,
            aois: [
              {
                name: stored,
                display_name: label,
                src_id: "239",
                source: "oil_palm",
                subtype: "oil-palm-concession",
              },
            ],
          },
        },
      ],
      [],
      null
    );

    expect(uiContext.aoi_selected?.aoi).toMatchObject({
      name: stored,
      display_name: label,
      src_id: "239",
    });
    expect(uiContext.aoi_selected?.aoi_name).toBe(label);
    expect(keys.aoi).toBe(
      aoiContextKey(label, { source: "oil_palm", src_id: "239" })
    );
  });

  it("derives dataset_selected and a daterange from a dataset layer + date range", () => {
    const dateRange = {
      start: new Date(2020, 0, 1),
      end: new Date(2023, 11, 31),
    };
    const { uiContext, keys, snapshot } = deriveContext(
      [datasetMainLayer],
      [],
      dateRange
    );

    expect(uiContext.dataset_selected).toEqual({
      dataset: DATASET_BY_ID[datasetId],
    });
    expect(keys.dataset).toBe(`${datasetId}:`);
    expect(uiContext.daterange_selected).toEqual({
      start_date: "2020-01-01",
      end_date: "2023-12-31",
    });
    expect(keys.daterange).toBe("2020-01-01|2023-12-31");
    expect(snapshot.datasets).toEqual(["Tree cover loss"]);
    expect(snapshot.daterange).toEqual({
      start_date: "2020-01-01",
      end_date: "2023-12-31",
    });
  });

  it("sends the same dataset identity and names in another locale", async () => {
    const treeCoverLoss: Layer = {
      id: "ds-tcl",
      name: "Tree cover loss",
      type: "raster",
      visible: true,
      datasetId: DATASET_IDS.treeCoverLoss,
    };
    const agriculture: Layer = {
      id: "dataset-12",
      name: "agriculture",
      type: "raster",
      visible: true,
      datasetId: 12,
    };
    const englishLoss = deriveContext([treeCoverLoss], [], null);
    const englishAgriculture = deriveContext([agriculture], [], null);

    await i18n.changeLanguage("es");
    try {
      const spanishLoss = deriveContext([treeCoverLoss], [], null);
      expect(spanishLoss.uiContext).toEqual(englishLoss.uiContext);
      expect(spanishLoss.uiContext.dataset_selected?.dataset.dataset_name).toBe(
        "Tree cover loss"
      );
      expect(spanishLoss.snapshot.datasets).toEqual(["Tree cover loss"]);

      const spanishAgriculture = deriveContext([agriculture], [], null);
      expect(spanishAgriculture.uiContext).toEqual(
        englishAgriculture.uiContext
      );
      expect(
        spanishAgriculture.uiContext.dataset_selected?.dataset.dataset_name
      ).toBe("Land GHG Monitoring System (LGMS)");
      expect(
        spanishAgriculture.uiContext.dataset_selected?.dataset.selected_layer
      ).toBe("agriculture");
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("names the one layer on the map and re-keys when it's switched", () => {
    // Multi-layer siblings are mutually exclusive: switching layers in the
    // catalog replaces the dataset's single map layer (buildDatasetLayers).
    const lgmsLayer: Layer = {
      id: "dataset-12",
      name: "lgms",
      type: "raster",
      visible: true,
      datasetId: 12,
    };
    const before = deriveContext([lgmsLayer], [], null);
    const after = deriveContext(
      [{ ...lgmsLayer, name: "agriculture" }],
      [],
      null
    );

    expect(before.uiContext.dataset_selected?.dataset.selected_layer).toBe(
      "lgms"
    );
    expect(after.uiContext.dataset_selected?.dataset.selected_layer).toBe(
      "agriculture"
    );
    expect(before.keys.dataset).not.toBe(after.keys.dataset);
  });

  it("still names the layer when only one sibling of a multi-layer dataset is active", () => {
    const lulucfLayer: Layer = {
      id: "dataset-12",
      name: "lulucf",
      type: "raster",
      visible: true,
      datasetId: 12,
    };
    const { uiContext, keys } = deriveContext([lulucfLayer], [], null);

    expect(uiContext.dataset_selected?.dataset.selected_layer).toBe("lulucf");
    // Distinguishable from both "12:" (single-layer dataset) and
    // "12:agriculture" (the other sibling active instead).
    expect(keys.dataset).toBe("12:lulucf");
  });

  it.each([
    ["hidden via the eye toggle", { visible: false }],
    ["faded out to opacity 0", { opacity: 0 }],
  ])("names no selected_layer when the layer is %s", (_, hidden) => {
    const agricultureLayer: Layer = {
      id: "dataset-12",
      name: "agriculture",
      type: "raster",
      visible: true,
      datasetId: 12,
      ...hidden,
    };
    const { uiContext, keys } = deriveContext([agricultureLayer], [], null);

    expect(uiContext.dataset_selected?.dataset.selected_layer).toBeUndefined();
    expect(keys.dataset).toBe("12:");
  });

  it("ignores hidden area layers and context sub-layers", () => {
    const hiddenArea: Layer = { ...aiAreaLayer, id: "hidden", visible: false };
    const subLayer: Layer = {
      id: "ds-sub",
      name: "context",
      type: "vector",
      visible: true,
      datasetId,
      parentLayerId: "ds-main",
    };
    const { uiContext, snapshot } = deriveContext(
      [hiddenArea, subLayer],
      [],
      null
    );

    expect(uiContext.aoi_selected).toBeUndefined();
    expect(uiContext.dataset_selected).toBeUndefined();
    expect(snapshot.areas).toBeUndefined();
  });

  it("omits layers the user dismissed from chat context", () => {
    const { uiContext, snapshot } = deriveContext(
      [aiAreaLayer, datasetMainLayer],
      [],
      null,
      new Set([aiAreaLayer.id, datasetMainLayer.id])
    );

    expect(uiContext.aoi_selected).toBeUndefined();
    expect(uiContext.dataset_selected).toBeUndefined();
    expect(snapshot.areas).toBeUndefined();
    expect(snapshot.datasets).toBeUndefined();
  });
});

describe("diffUiContext", () => {
  it("sends every present slot when nothing was sent before", () => {
    const { uiContext, keys } = deriveContext(
      [aiAreaLayer, datasetMainLayer],
      [],
      null
    );
    const ui = diffUiContext(uiContext, keys, emptyContextKeys());

    expect(ui.aoi_selected).toBeDefined();
    expect(ui.dataset_selected).toBeDefined();
  });

  it("drops slots that are unchanged since the last send", () => {
    const { uiContext, keys } = deriveContext(
      [aiAreaLayer, datasetMainLayer],
      [],
      null
    );
    // Same context already sent → nothing new to announce.
    const ui = diffUiContext(uiContext, keys, keys);

    expect(ui).toEqual({});
  });

  it("re-sends only the slot whose identity changed", () => {
    const { uiContext, keys } = deriveContext(
      [aiAreaLayer, datasetMainLayer],
      [],
      null
    );
    // The dataset was sent before, but a different area is now active.
    const last = { ...keys, aoi: "Somewhere else" };
    const ui = diffUiContext(uiContext, keys, last);

    expect(ui.aoi_selected).toBeDefined();
    expect(ui.dataset_selected).toBeUndefined();
  });

  it("clears a slot that was sent and that the map no longer has", () => {
    const before = deriveContext([aiAreaLayer, datasetMainLayer], [], null);
    const { uiContext, keys } = deriveContext([datasetMainLayer], [], null);

    const ui = diffUiContext(uiContext, keys, before.keys);

    expect(ui).toEqual({ aoi_selected: null });
  });

  it("sends no clear for a slot that was never sent", () => {
    const { uiContext, keys } = deriveContext([datasetMainLayer], [], null);

    const ui = diffUiContext(uiContext, keys, emptyContextKeys());

    expect("aoi_selected" in ui).toBe(false);
    expect("daterange_selected" in ui).toBe(false);
  });

  it("announces or clears every slot when the agent's selection is unknown", () => {
    const { uiContext, keys } = deriveContext([aiAreaLayer], [], null);

    const ui = diffUiContext(uiContext, keys, unknownContextKeys());

    expect(ui.aoi_selected).toBeDefined();
    expect(ui.dataset_selected).toBeNull();
    expect(ui.daterange_selected).toBeNull();
  });
});

describe("humanLineContext", () => {
  it("takes the area and the dates stored with the message", () => {
    expect(
      humanLineContext({
        aoi_selection: { name: "Pará", aois: [] },
        start_date: "2018-01-01",
        end_date: "2022-12-31",
      })
    ).toEqual({
      areas: ["Pará"],
      daterange: { start_date: "2018-01-01", end_date: "2022-12-31" },
    });
  });

  it("labels a concession by its display name, as the live pick does", () => {
    expect(
      humanLineContext({
        aoi_selection: {
          name: "Cleaned name",
          aois: [
            {
              name: "Cleaned name",
              display_name: "Picked label",
              src_id: "c1",
              source: "concession",
              subtype: "oil-palm",
            },
          ],
        },
      })
    ).toEqual({ areas: ["Picked label"] });
  });

  it("is empty when the message stored no context", () => {
    expect(humanLineContext({})).toEqual({});
  });
});
