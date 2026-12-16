import { describe, expect, it } from "vitest";

import {
  buildParams,
  contextLegendFor,
  legendSymbology,
} from "@/app/components/legend/legendModel";
import {
  CONTEXT_LAYER_METADATA,
  DATASET_CARD_BY_ID,
  type DatasetLegendConfig,
} from "@/app/constants/datasets";

const legend = (
  overrides: Partial<DatasetLegendConfig>
): DatasetLegendConfig => ({
  title: "Layer",
  color: "#000000",
  type: "symbol",
  info: "",
  note: "",
  items: [
    { color: "#111111", label: "Low" },
    { color: "#222222", label: "Mid" },
    { color: "#333333", label: "High" },
  ],
  ...overrides,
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
      buildParams({}, { startDate: "2001-01-01", endDate: "2025-12-31" })
    ).toEqual([{ label: "YEARS", value: "2001–25" }]);
  });

  it("gives a wide DATES chip for a daily dataset", () => {
    expect(
      buildParams(
        { legendPeriod: "days" },
        { startDate: "2025-03-01", endDate: "2025-03-31" }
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
      buildParams({ legendPeriod: "days" }, { endDate: "2025-03-31" })
    ).toEqual([]);
  });
});
