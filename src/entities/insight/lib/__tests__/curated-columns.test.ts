import { afterEach, describe, expect, it } from "vitest";

import { i18n } from "@/src/shared/lib/i18n";
import { curatedColumnLabel, curatedTableHeader } from "../curated-columns";

describe("curatedColumnLabel", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it("names the area columns without the backend's jargon", () => {
    expect(curatedColumnLabel("aoi_id")).toBe("Area ID");
    expect(curatedColumnLabel("aoi_type")).toBe("Area type");
  });

  it("follows the language on show", async () => {
    await i18n.changeLanguage("fr");
    expect(curatedColumnLabel("area_ha")).toBe("Superficie (ha)");
  });

  it("knows nothing of a column the backend adds later", () => {
    expect(curatedColumnLabel("peat_depth_m")).toBeUndefined();
  });
});

describe("curatedTableHeader", () => {
  afterEach(() => i18n.changeLanguage("en"));

  const header = curatedTableHeader(["Confiance élevée", "peat_depth_m"]);

  it("shows a series the app has worded as it is", () => {
    expect(header("Confiance élevée")).toBe("Confiance élevée");
  });

  it("names a column of the table", () => {
    expect(header("area_ha")).toBe("Area (ha)");
  });

  it("names every column of the land cover transitions table", async () => {
    await i18n.changeLanguage("fr");
    const transitions = {
      land_cover_class_start: "Tree cover",
      land_cover_class_end: "Cropland",
      area_ha: 1200,
      aoi_id: "BRA.4.56",
    };
    expect(Object.keys(transitions).map(curatedTableHeader())).toEqual([
      "Classe initiale d’occupation du sol",
      "Classe finale d’occupation du sol",
      "Superficie (ha)",
      i18n.t("analysis.column.areaId"),
    ]);
  });

  it("leaves a key to be made readable, a series or not", () => {
    expect(header("peat_depth_m")).toBeUndefined();
    expect(header("value")).toBeUndefined();
  });
});
