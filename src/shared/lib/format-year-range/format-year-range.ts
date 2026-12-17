/**
 * Shared date-range formatting for parameter chips. Both the insight workspace
 * (AnalysisParamsChips) and the map legend (LayerEntry) surface the same
 * "YEAR(S)" chip, and the legend and imagery legend share the "DATES" chip;
 * this keeps their parsing, labelling and chip shape identical. Labels
 * and dates are worded in the language on show when the chip is built.
 */
import { format, isValid, parseISO } from "date-fns";
import { formatDateSpan } from "@/src/shared/lib/format-date";
import { activeLocale, i18n } from "@/src/shared/lib/i18n";
import type { ParamChipValue } from "@/src/shared/ui/ParamChip";

const EN_DASH = "–";

export interface YearParam {
  label: string;
  value: string;
}

/** Extract a 4-digit year from a year number or an ISO date string. */
function toYear(value: number | string): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  // Callers pass either year numbers or ISO dates ("YYYY-…"); read the prefix.
  const prefix = value.slice(0, 4);
  return /^\d{4}$/.test(prefix) ? Number(prefix) : null;
}

/**
 * The year chip for two settled years. Equal bounds collapse to a single
 * "YEAR" (e.g. "2020"); differing bounds become a compact "YEARS" range with
 * a 2-digit end year (e.g. "2020–23").
 */
export function yearParam(startYear: number, endYear: number): YearParam {
  if (startYear === endYear) {
    return { label: i18n.t("paramChip.year"), value: String(startYear) };
  }
  // Compact end year to its last two digits: 2020–2023 → "2020–23".
  const endShort = String(endYear).slice(-2);
  return {
    label: i18n.t("paramChip.years"),
    value: `${startYear}${EN_DASH}${endShort}`,
  };
}

/**
 * Builds the year chip from a start/end pair given as year numbers or date
 * strings, via `yearParam`. Returns undefined when either bound is missing or
 * unparseable.
 */
export function buildYearParam(
  start: number | string | null | undefined,
  end: number | string | null | undefined
): YearParam | undefined {
  if (start == null || end == null) return undefined;
  const startYear = toYear(start);
  const endYear = toYear(end);
  if (startYear == null || endYear == null) return undefined;
  return yearParam(startYear, endYear);
}

/** The DATES chip around an already-formatted date range. */
export function buildDatesParam(value: string): ParamChipValue {
  return {
    label: i18n.t("paramChip.dates"),
    value,
    // Wide enough for a cross-year range in any language ("28 de dez. de 2025
    // – 4 de jan. de 2026" is the longest); the default 15ch would hide the
    // end date behind an ellipsis.
    maxValueWidth: "38ch",
  };
}

/**
 * Compact date range for a DATES chip, e.g. "May 28 – Jun 3, 2026". The start
 * year is left out within one year, so the chip fits the dashboard legend's
 * 300px width; other languages get their own form ("28 mai – 3 juin 2026").
 * Undefined when a bound is not an ISO date.
 */
export function formatDateRange(
  startIso: string,
  endIso: string
): string | undefined {
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  if (!isValid(start) || !isValid(end)) return undefined;
  const locale = activeLocale();
  if (locale !== "en") {
    return formatDateSpan(start, end, locale, {
      withYear: true,
      order: "month-first",
    });
  }
  const startLabel =
    start.getFullYear() === end.getFullYear()
      ? format(start, "MMM d")
      : format(start, "MMM d, yyyy");
  return `${startLabel} ${EN_DASH} ${format(end, "MMM d, yyyy")}`;
}
