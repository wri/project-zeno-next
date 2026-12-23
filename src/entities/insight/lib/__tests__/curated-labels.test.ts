import { afterEach, describe, expect, it } from "vitest";

import { i18n } from "@/src/shared/lib/i18n";
import type { InsightWidget } from "../../model/insight-widget";
import { withCuratedLabels } from "../curated-labels";

const widget = (over: Partial<InsightWidget>): InsightWidget => ({
  type: "bar",
  title: "Chart",
  description: "",
  data: [],
  xAxis: "",
  yAxis: "area_ha",
  curated: true,
  ...over,
});

// The charts as the backend sends them to a reader whose profile is in
// Portuguese, whatever language the app is in.
const alerts = widget({
  type: "stacked-bar",
  xAxis: "alert_date",
  seriesFields: ["Confiança máxima", "Confiança alta", "Confiança baixa"],
  colorMap: {
    "Confiança máxima": "#C92A6D",
    "Confiança alta": "#DC6699",
    "Confiança baixa": "#EDA4C2",
  },
  data: [
    {
      alert_date: "2025-01-01",
      "Confiança máxima": 1,
      "Confiança alta": 2,
      "Confiança baixa": 0,
    },
    { alert_date: "2025-01-02" },
  ],
});

const naturalForest = widget({
  type: "stacked-bar",
  xAxis: "tree_cover_loss_year",
  seriesFields: ["Outra cobertura arbórea", "Floresta natural"],
  data: [
    {
      tree_cover_loss_year: 2021,
      "Outra cobertura arbórea": 5,
      "Floresta natural": 7,
    },
  ],
});

const forestFlux = widget({
  xAxis: "flux",
  yAxis: "carbon_MgCO2e",
  seriesFields: [],
  data: [
    { flux: "Emissões brutas", carbon_MgCO2e: 9 },
    { flux: "Remoções brutas", carbon_MgCO2e: -4 },
    { flux: "Fluxo líquido", carbon_MgCO2e: 5 },
  ],
});

const fires = widget({
  type: "pie",
  xAxis: "cause",
  data: [
    { cause: "Incêndios", area_ha: 3 },
    { cause: "Outras causas", area_ha: 8 },
  ],
});

const show = (w: InsightWidget) => withCuratedLabels(w, i18n.t);

describe("withCuratedLabels", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it("renames a series in its fields, rows and colours at once", async () => {
    await i18n.changeLanguage("fr");
    const shown = show(alerts);
    const [highest, high, low] = [
      "Confiance la plus élevée",
      "Confiance élevée",
      "Confiance faible",
    ];

    expect(shown.seriesFields).toEqual([highest, high, low]);
    expect(shown.colorMap).toEqual({
      [highest]: "#C92A6D",
      [high]: "#DC6699",
      [low]: "#EDA4C2",
    });
    expect(shown.data).toEqual([
      { alert_date: "2025-01-01", [highest]: 1, [high]: 2, [low]: 0 },
      { alert_date: "2025-01-02" },
    ]);
  });

  it("names the natural forest split, bottom series first", () => {
    const shown = show(naturalForest);
    expect(shown.seriesFields).toEqual(["Other tree cover", "Natural forest"]);
    expect(shown.data).toEqual([
      {
        tree_cover_loss_year: 2021,
        "Other tree cover": 5,
        "Natural forest": 7,
      },
    ]);
  });

  it("names the categories of a chart that has one bar or slice for each", () => {
    expect(show(forestFlux).data).toEqual([
      { flux: "Gross emissions", carbon_MgCO2e: 9 },
      { flux: "Gross removals", carbon_MgCO2e: -4 },
      { flux: "Net flux", carbon_MgCO2e: 5 },
    ]);
    expect(show(fires).data).toEqual([
      { cause: "Fires", area_ha: 3 },
      { cause: "Other", area_ha: 8 },
    ]);
  });

  it.each(["en", "es", "fr", "pt", "id", "zh"])(
    "keeps the names of one chart apart in %s",
    async (locale) => {
      await i18n.changeLanguage(locale);
      for (const chart of [alerts, naturalForest]) {
        const names = show(chart).seriesFields!;
        expect(new Set(names).size).toBe(names.length);
      }
    }
  );

  it.each<[string, InsightWidget]>([
    ["an AI-assisted chart", { ...alerts, curated: false }],
    [
      "a chart with another number of series",
      { ...alerts, seriesFields: ["Confiança alta", "Confiança baixa"] },
    ],
    [
      "the alerts line chart of an older insight",
      { ...alerts, type: "line", seriesFields: ["high", "highest", "low"] },
    ],
    [
      "the fires split, whose series are columns",
      {
        ...naturalForest,
        seriesFields: [
          "tree_cover_loss_from_fires_area_ha",
          "tree_cover_loss_non_fires_area_ha",
        ],
      },
    ],
    [
      "a chart with another number of categories",
      { ...fires, data: [{ cause: "Incêndios", area_ha: 3 }] },
    ],
  ])("leaves %s as it came", (_, chart) => {
    expect(show(chart)).toBe(chart);
  });
});
