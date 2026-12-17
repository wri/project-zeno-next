import { afterEach, describe, expect, it } from "vitest";

import { applyPaletteOverride } from "../applyPaletteOverride";
import { legendSymbology } from "../legendModel";
import {
  DATASET_IDS,
  type DatasetLegendConfig,
} from "@/app/constants/datasets";
import { i18n } from "@/src/shared/lib/i18n";
import type { DatasetPalette } from "@/app/schemas/api/datasets/get";

function makeLegend(
  type: DatasetLegendConfig["type"],
  items: DatasetLegendConfig["items"]
): DatasetLegendConfig {
  return {
    title: "Test dataset",
    color: "#000000",
    items,
    type,
    info: "",
    note: "",
  };
}

function makePalette(overrides: Partial<DatasetPalette> = {}): DatasetPalette {
  return {
    // No catalogue dataset, so no category has a catalog key.
    dataset_id: -1,
    dataset_name: "Test dataset",
    categories: [],
    series_color: null,
    divergent_colors: null,
    legend_categories: true,
    ...overrides,
  };
}

const GRADIENT_ITEMS = [
  { label: { text: "Low" }, color: "#eeeeee" },
  { label: { text: "High" }, color: "#111111" },
];

describe("applyPaletteOverride", () => {
  it("returns the static legend unchanged when no palette has loaded", () => {
    const legend = makeLegend("categorical", GRADIENT_ITEMS);
    expect(applyPaletteOverride(legend, undefined)).toBe(legend);
  });

  it("replaces categorical items with the registry categories", () => {
    const legend = makeLegend("categorical", [
      { label: { text: "Stale" }, color: "#ffffff" },
    ]);
    const result = applyPaletteOverride(
      legend,
      makePalette({
        categories: [
          { slug: "natural", label_en: "Natural", color: "#4CAF50" },
          { slug: "non_natural", label_en: "Non-natural", color: "#9E9E9E" },
        ],
      })
    );

    expect(result.items).toEqual([
      { label: { text: "Natural" }, color: "#4CAF50" },
      { label: { text: "Non-natural" }, color: "#9E9E9E" },
    ]);
  });

  describe("in another language", () => {
    afterEach(() => i18n.changeLanguage("en"));

    it("names a category by its slug's key, and keeps an unknown slug's English", async () => {
      const result = applyPaletteOverride(
        makeLegend("categorical", []),
        makePalette({
          dataset_id: DATASET_IDS.landCover,
          categories: [
            { slug: "tree_cover", label_en: "Tree cover", color: "#246E24" },
            { slug: "new_class", label_en: "New class", color: "#123456" },
          ],
        })
      );

      await i18n.changeLanguage("es");
      expect(legendSymbology(result)).toMatchObject({
        classes: [
          { label: "Cobertura arbórea", color: "#246E24" },
          { label: "New class", color: "#123456" },
        ],
      });
    });
  });

  it("applies the series color to symbol legends without expanding categories", () => {
    const legend = makeLegend("symbol", [
      { label: { text: "Loss" }, color: "#ffffff" },
    ]);
    const result = applyPaletteOverride(
      legend,
      makePalette({ series_color: "#ABCDEF" })
    );

    expect(result.color).toBe("#ABCDEF");
    expect(result.items).toEqual([
      { label: { text: "Loss" }, color: "#ABCDEF" },
    ]);
  });

  it("keeps hand-curated items when legend_categories is false", () => {
    const legend = makeLegend("categorical", [
      { label: { text: "Natural" }, color: "#4CAF50" },
      { label: { text: "Everything else" }, color: "#9E9E9E" },
    ]);
    const result = applyPaletteOverride(
      legend,
      makePalette({
        legend_categories: false,
        categories: [
          { slug: "natural", label_en: "Natural", color: "#4CAF50" },
          { slug: "cropland", label_en: "Cropland", color: "#fff183" },
        ],
      })
    );

    expect(result.items).toEqual(legend.items);
  });

  // Gradient legends read items[0]/items[last] as the min/max endpoints, so a
  // category list or a flattened series color would render nonsense there.
  it.each(["sequential", "divergent"] as const)(
    "leaves %s gradient legends untouched",
    (type) => {
      const legend = makeLegend(type, GRADIENT_ITEMS);
      const palette = makePalette({
        series_color: "#ABCDEF",
        categories: [{ slug: "a", label_en: "A", color: "#123456" }],
      });

      expect(applyPaletteOverride(legend, palette)).toBe(legend);
    }
  );
});
