import { afterEach, describe, expect, it } from "vitest";

import { contextLegendFor } from "@/app/components/legend/legendModel";
import { DATASET_CARD_BY_ID, DATASET_IDS } from "@/app/constants/datasets";
import { i18n } from "@/src/shared/lib/i18n";
import { mapLegendFor } from "../mapLegend";
import type { MapWidgetLayer } from "../mapWidgets";

const layer = (overrides: Partial<MapWidgetLayer> = {}): MapWidgetLayer => ({
  kind: "dataset",
  title: "Map",
  tileUrl: "https://tiles.example.org/{z}/{x}/{y}.png",
  ...overrides,
});

/** The symbology of a layer that must have a legend. */
const symbologyOf = (l: MapWidgetLayer) => {
  const legend = mapLegendFor(l);
  if (!legend) throw new Error("expected a legend");
  return legend.symbology;
};

/** The classes of a layer whose legend must be classes. */
const classesOf = (l: MapWidgetLayer) => {
  const symbology = symbologyOf(l);
  if (symbology.kind !== "classes") throw new Error("expected classes");
  return symbology.classes;
};

describe("mapLegendFor", () => {
  describe("in another language", () => {
    afterEach(() => i18n.changeLanguage("en"));

    it("translates the classes and keeps the dataset name in English", async () => {
      await i18n.changeLanguage("es");
      const l = layer({ datasetId: DATASET_IDS.integratedAlerts });
      expect(mapLegendFor(l)?.title).toBe("Integrated Disturbance Alerts");
      expect(classesOf(l).map((c) => c.label)).toEqual([
        "Confianza baja",
        "Confianza alta",
        "Confianza más alta",
      ]);
    });
  });

  it.each([
    ["imagery", layer({ kind: "imagery" })],
    ["a dataset without a card", layer({ datasetId: -1 })],
  ])("has no legend for %s", (_, l) => {
    expect(mapLegendFor(l)).toBeNull();
  });

  it("lists a symbol legend's classes in order", () => {
    const l = layer({ datasetId: 11 });
    expect(mapLegendFor(l)?.title).toBe("Integrated Disturbance Alerts");
    expect(classesOf(l)).toEqual([
      { label: "Low confidence", color: "#EDA4C2" },
      { label: "High confidence", color: "#DC6699" },
      { label: "Highest confidence", color: "#C92A6D" },
    ]);
  });

  it("lists every class of a categorical legend", () => {
    const classes = classesOf(layer({ datasetId: 1 }));
    expect(classes).toHaveLength(9);
    expect(classes[0]).toEqual({ label: "Tree cover", color: "#246E24" });
  });

  it("gives a divergent legend a scale with its end labels, not classes", () => {
    const symbology = symbologyOf(layer({ datasetId: 6 }));
    expect(symbology).toMatchObject({
      kind: "divergent",
      minLabel: "<-1500 (sink)",
      maxLabel: ">1500 (source)",
      unit: "tCO2e/ha",
    });
    expect(symbology.kind !== "classes" && symbology.colors[0]).toBe("#151d44");
  });

  it("puts the year range and canopy on one line", () => {
    const legend = mapLegendFor(
      layer({
        datasetId: DATASET_IDS.treeCoverLoss,
        parameters: { canopy_cover: 30 },
        startDate: "2001-01-01",
        endDate: "2025-12-31",
      })
    );
    expect(legend?.params).toBe("YEARS 2001–25 · CANOPY > 30%");
  });

  it("shows full dates for daily alerts, so two ranges in one year differ", () => {
    const legend = mapLegendFor(
      layer({ datasetId: 11, startDate: "2025-03-01", endDate: "2025-03-31" })
    );
    expect(legend?.params).toBe("DATES Mar 1 – Mar 31, 2025");
  });

  it("has an empty settings line and no context when the layer has none", () => {
    const legend = mapLegendFor(layer({ datasetId: 1 }));
    expect(legend?.params).toBe("");
    expect(legend?.context).toBeUndefined();
  });

  it("names the context layer the data sits within", () => {
    const legend = mapLegendFor(
      layer({
        datasetId: DATASET_IDS.treeCoverLoss,
        context: {
          tileUrl: "https://tiles.example.org/pf/{z}/{x}/{y}.png",
          name: "primary_forest",
        },
      })
    );
    expect(legend?.context).toEqual(contextLegendFor("primary_forest"));
  });

  it("opens the layer's dataset card from its info button", () => {
    const card = DATASET_CARD_BY_ID[DATASET_IDS.treeCoverLoss];
    expect(
      mapLegendFor(layer({ datasetId: DATASET_IDS.treeCoverLoss }))?.info
    ).toEqual({ kind: "dataset", card: { dataset: card, img: card.img } });
  });
});
