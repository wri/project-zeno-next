import { afterEach, describe, it, expect } from "vitest";
import { i18n } from "@/src/shared/lib/i18n";
import {
  buildYearParam,
  formatDateRange,
  yearParam,
} from "../format-year-range";

describe("yearParam", () => {
  it.each([
    [2020, 2020, { label: "YEAR", value: "2020" }],
    [2020, 2023, { label: "YEARS", value: "2020–23" }],
  ])("builds the chip for %i to %i", (start, end, expected) => {
    expect(yearParam(start, end)).toEqual(expected);
  });
});

describe("buildYearParam", () => {
  it("collapses equal bounds to a single YEAR", () => {
    expect(buildYearParam(2020, 2020)).toEqual({
      label: "YEAR",
      value: "2020",
    });
  });

  it("formats differing bounds as a YEARS range with a 2-digit end year", () => {
    expect(buildYearParam(2020, 2023)).toEqual({
      label: "YEARS",
      value: "2020–23",
    });
  });

  it("parses the year from ISO date strings", () => {
    expect(buildYearParam("2001-01-01", "2025-12-31")).toEqual({
      label: "YEARS",
      value: "2001–25",
    });
  });

  it("returns undefined when a bound is missing", () => {
    expect(buildYearParam(2020, undefined)).toBeUndefined();
    expect(buildYearParam(null, 2023)).toBeUndefined();
  });

  it("returns undefined when a bound is unparseable", () => {
    expect(buildYearParam("not-a-date", "2023")).toBeUndefined();
  });
});

describe("formatDateRange", () => {
  it("leaves out the start year within one year", () => {
    expect(formatDateRange("2025-03-01", "2025-10-31")).toBe(
      "Mar 1 – Oct 31, 2025"
    );
  });

  it("writes the month once within one month", () => {
    expect(formatDateRange("2026-06-12", "2026-06-16")).toBe("Jun 12–16, 2026");
  });

  it("gives both years for a cross-year range", () => {
    expect(formatDateRange("2023-12-01", "2026-11-06")).toBe(
      "Dec 1, 2023 – Nov 6, 2026"
    );
  });

  it("returns undefined when a bound is not an ISO date", () => {
    expect(formatDateRange("not-a-date", "2025-10-31")).toBeUndefined();
  });
});

describe("formatDateRange in the language on show", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it.each([
    ["fr", "1 mars – 31 oct. 2025", "28 déc. 2025 – 4 janv. 2026"],
    ["zh", "2025/3/1 – 2025/10/31", "2025/12/28 – 2026/1/4"],
  ])("writes the range as %s does", async (locale, oneYear, acrossYears) => {
    await i18n.changeLanguage(locale);
    // Intl sets thin spaces around the dash.
    const range = (start: string, end: string) =>
      formatDateRange(start, end)?.replace(/\s/g, " ");
    expect(range("2025-03-01", "2025-10-31")).toBe(oneYear);
    expect(range("2025-12-28", "2026-01-04")).toBe(acrossYears);
  });
});
