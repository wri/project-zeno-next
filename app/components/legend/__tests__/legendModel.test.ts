import { afterEach, describe, expect, it } from "vitest";

import {
  buildParams,
  contextLegendFor,
  legendSymbology,
} from "@/app/components/legend/legendModel";
import {
  CONTEXT_LAYER_METADATA,
  DATASET_CARDS,
  DATASET_CARD_BY_ID,
  DATASET_IDS,
  PALETTE_CATEGORY_LABELS,
  type DatasetLegendConfig,
} from "@/app/constants/datasets";
import { catalogs, i18n } from "@/src/shared/lib/i18n";

/** Every legend the catalogue ships: cards, their sub-layers, context layers. */
const catalogueLegends = (): DatasetLegendConfig[] =>
  [
    ...DATASET_CARDS.flatMap((card) => [
      card.legend,
      ...(card.layers ?? []).map((l) => l.legend),
    ]),
    ...Object.values(CONTEXT_LAYER_METADATA).map((meta) => meta.legend),
  ].filter((l): l is DatasetLegendConfig => l != null);

const legend = (
  overrides: Partial<DatasetLegendConfig>
): DatasetLegendConfig => ({
  title: "Layer",
  color: "#000000",
  type: "symbol",
  info: "",
  note: "",
  items: [
    { color: "#111111", label: { text: "Low" } },
    { color: "#222222", label: { text: "Mid" } },
    { color: "#333333", label: { text: "High" } },
  ],
  ...overrides,
});

/** The legend of a catalogue card that must have one. */
const cardLegend = (datasetId: number): DatasetLegendConfig => {
  const legend = DATASET_CARD_BY_ID[datasetId]?.legend;
  if (!legend) throw new Error(`no legend for dataset ${datasetId}`);
  return legend;
};

describe("legend class labels", () => {
  afterEach(() => i18n.changeLanguage("en"));

  // A word written as `{ text }` would ship untranslated: only symbols and
  // numbers may skip the catalog.
  it("keys every class with words in the English catalog", () => {
    const labels = catalogueLegends().flatMap((l) =>
      (l.items ?? []).flatMap((i) => (i.label ? [i.label] : []))
    );
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      if (typeof label === "string") expect(catalogs.en).toHaveProperty(label);
      else expect(label.text, label.text).not.toMatch(/\p{L}{2}/u);
    }
    for (const keys of Object.values(PALETTE_CATEGORY_LABELS)) {
      for (const key of Object.values(keys)) {
        expect(catalogs.en).toHaveProperty(key);
      }
    }
  });

  it("shows the classes in the language on show and leaves symbols as they are", async () => {
    await i18n.changeLanguage("es");

    expect(legendSymbology(cardLegend(DATASET_IDS.landCover))).toMatchObject({
      classes: expect.arrayContaining([
        expect.objectContaining({ label: "Cobertura arbórea" }),
      ]),
    });
    expect(
      legendSymbology(cardLegend(DATASET_IDS.forestGhgNetFlux))
    ).toMatchObject({
      minLabel: "<-1500 (sumidero)",
      maxLabel: ">1500 (fuente)",
      unit: "tCO2e/ha",
    });
    expect(legendSymbology(cardLegend(DATASET_IDS.lgms))).toMatchObject({
      minLabel: "<−30",
      maxLabel: ">90",
      unit: "Mg CO2e/yr",
    });
  });
});

describe("legendSymbology", () => {
  it("reads a symbol legend as classes and keeps its unit", () => {
    expect(legendSymbology(legend({ type: "symbol", unit: "ha" }))).toEqual({
      kind: "symbol",
      classes: [
        { label: "Low", color: "#111111" },
        { label: "Mid", color: "#222222" },
        { label: "High", color: "#333333" },
      ],
      unit: "ha",
    });
  });

  it("keeps a categorical legend apart from a symbol one", () => {
    const s = legendSymbology(legend({ type: "categorical", unit: null }));
    expect(s).toMatchObject({ kind: "categorical", unit: "" });
  });

  it("reads a divergent legend as a scale between its end labels", () => {
    expect(
      legendSymbology(legend({ type: "divergent", unit: "t/ha" }))
    ).toEqual({
      kind: "divergent",
      colors: ["#111111", "#222222", "#333333"],
      minLabel: "Low",
      maxLabel: "High",
      unit: "t/ha",
    });
  });
});

describe("contextLegendFor", () => {
  it("takes the title, first item colour, card and note from the metadata", () => {
    const legend = CONTEXT_LAYER_METADATA.primary_forest.legend;
    const card = DATASET_CARD_BY_ID[100];
    expect(contextLegendFor("primary_forest")).toEqual({
      title: "Primary Forests (2001)",
      color: legend?.items?.[0]?.color,
      info: {
        kind: "dataset",
        card: { dataset: card, img: card.img },
        note: legend?.info,
      },
    });
  });

  it("opens the source dataset's card for a filter layer", () => {
    // The natural forest filter is a class of the SBTN Natural Lands Map, so
    // its info button describes that map; its info stays as the filter note.
    expect(contextLegendFor("natural_forest").info).toMatchObject({
      kind: "dataset",
      card: { dataset: DATASET_CARD_BY_ID[3] },
    });
  });

  it("falls back to the name and a grey swatch for an unknown layer", () => {
    expect(contextLegendFor("mystery")).toEqual({
      title: "mystery",
      color: "#888",
      info: undefined,
    });
  });
});

describe("buildParams date chip", () => {
  it("gives a YEAR(S) chip by default", () => {
    expect(
      buildParams(
        {},
        { startDate: "2001-01-01", endDate: "2025-12-31" },
        undefined
      )
    ).toEqual([{ label: "YEARS", value: "2001–25" }]);
  });

  it("gives a wide DATES chip for a daily dataset", () => {
    expect(
      buildParams(
        { legendPeriod: "days" },
        { startDate: "2025-03-01", endDate: "2025-03-31" },
        undefined
      )
    ).toEqual([
      {
        label: "DATES",
        value: "Mar 1 – Mar 31, 2025",
        maxValueWidth: "26ch",
      },
    ]);
  });

  it("gives no chip when a bound is missing", () => {
    expect(
      buildParams(
        { legendPeriod: "days" },
        { endDate: "2025-03-31" },
        undefined
      )
    ).toEqual([]);
  });

  it("falls back to the tiles' default range when a bound is missing", () => {
    expect(
      buildParams(
        { legendPeriod: "days" },
        { startDate: "2025-03-01" },
        { startDate: "2025-11-10", endDate: "2025-12-09" }
      )
    ).toEqual([
      {
        label: "DATES",
        value: "Nov 10 – Dec 9, 2025",
        maxValueWidth: "26ch",
      },
    ]);
  });

  it("prefers the layer's own dates to the tiles' default range", () => {
    expect(
      buildParams(
        { legendPeriod: "days" },
        { startDate: "2025-03-01", endDate: "2025-03-31" },
        { startDate: "2025-11-10", endDate: "2025-12-09" }
      )
    ).toEqual([
      {
        label: "DATES",
        value: "Mar 1 – Mar 31, 2025",
        maxValueWidth: "26ch",
      },
    ]);
  });
});
