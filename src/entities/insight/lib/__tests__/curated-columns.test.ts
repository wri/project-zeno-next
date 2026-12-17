import { afterEach, describe, expect, it } from "vitest";

import { toAxisLabel } from "@/app/utils/formatCharts";
import { i18n } from "@/src/shared/lib/i18n";
import {
  CURATED_COLUMNS,
  curatedColumnLabel,
  curatedTableHeader,
} from "../curated-columns";

describe("curatedColumnLabel", () => {
  afterEach(() => i18n.changeLanguage("en"));

  // Only a table shows these two, and "Aoi" is the backend's own jargon.
  const TABLE_ONLY = ["aoi_id", "aoi_type"];

  it.each(Object.keys(CURATED_COLUMNS).filter((c) => !TABLE_ONLY.includes(c)))(
    "reads in English as the axis always has: %s",
    (column) => {
      expect(curatedColumnLabel(column)).toBe(toAxisLabel(column));
    }
  );

  it("names the area columns without the backend's jargon", () => {
    expect(TABLE_ONLY.map(curatedColumnLabel)).toEqual([
      "Area ID",
      "Area type",
    ]);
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
  const header = curatedTableHeader(["Confiance élevée", "peat_depth_m"]);

  it("shows a series the app has worded as it is", () => {
    expect(header("Confiance élevée")).toBe("Confiance élevée");
  });

  it("names a column of the table", () => {
    expect(header("area_ha")).toBe("Area (ha)");
  });

  it("leaves a key to be made readable, a series or not", () => {
    expect(header("peat_depth_m")).toBeUndefined();
    expect(header("value")).toBeUndefined();
  });
});
