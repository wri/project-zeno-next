import { describe, expect, it } from "vitest";
import { isYearColumn } from "../year-column";

describe("isYearColumn", () => {
  it.each(["year", "Year", "tree_cover_loss_year"])("is one: %s", (key) => {
    expect(isYearColumn(key)).toBe(true);
  });

  it.each(["area_ha", "loss_ha_per_year", "yearly_loss_ha", undefined])(
    "is a magnitude, so keeps its separators: %s",
    (key) => {
      expect(isYearColumn(key)).toBe(false);
    }
  );
});
