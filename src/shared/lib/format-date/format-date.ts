import { format, isSameDay } from "date-fns";

import type { Locale } from "@/src/shared/lib/i18n";

/**
 * Which part leads in English: "Nov 15" (the dashboards list and banners) or
 * "15 Nov" (the alerts widget). Other locales always use their own order.
 */
export type DateOrder = "month-first" | "day-first";

/** The parts a date shows; every locale draws them in its own order and words. */
export interface DateParts {
  month: "short" | "long";
  year: boolean;
  /** The English order; other locales ignore it. */
  order: DateOrder;
}

/** The English date-fns pattern for `parts` ("MMM d, yyyy", "d MMMM yyyy"). */
function englishPattern({ month, year, order }: DateParts): string {
  const mmm = month === "long" ? "MMMM" : "MMM";
  if (order === "day-first") return year ? `d ${mmm} yyyy` : `d ${mmm}`;
  return year ? `${mmm} d, yyyy` : `${mmm} d`;
}

function intlFormat(locale: Locale, { month, year }: DateParts) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month,
    ...(year ? { year: "numeric" } : {}),
  });
}

/**
 * A calendar date. English keeps the designed forms ("15 Nov 2026", "Nov
 * 15"); every other locale shows the same parts in its own order and month
 * names.
 */
export function formatDate(
  date: Date,
  parts: DateParts,
  locale: Locale
): string {
  if (locale === "en") return format(date, englishPattern(parts));
  return intlFormat(locale, parts).format(date);
}

/** A month on a chart axis: "Dec 2025" or "Dec", "déc. 2025", "2025年12月". */
export function formatMonth(
  date: Date,
  { year }: { year: boolean },
  locale: Locale
): string {
  if (locale === "en") return format(date, year ? "MMM yyyy" : "MMM");
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  }).format(date);
}

/**
 * A span of days, writing each part once where the two ends share it and a
 * single date when they are the same day. English keeps the designed forms
 * (`order` picks which: "Oct 5–11" and "Oct 26 – Nov 1", or "11 – 17 Oct
 * 2026" and "28 Sep – 4 Oct 2026"); every other locale gets Intl's ("5–11
 * oct.", "10月5日至11日").
 */
export function formatDateSpan(
  start: Date,
  end: Date,
  locale: Locale,
  { withYear, order }: { withYear: boolean; order: DateOrder }
): string {
  const parts: DateParts = { month: "short", year: withYear, order };
  if (locale !== "en") return intlFormat(locale, parts).formatRange(start, end);
  const endText = format(end, englishPattern(parts));
  if (isSameDay(start, end)) return endText;
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (sameMonth && order === "month-first") {
    return `${format(start, englishPattern({ ...parts, year: false }))}–${format(end, withYear ? "d, yyyy" : "d")}`;
  }
  const startText = !sameYear
    ? format(start, englishPattern(parts))
    : sameMonth
      ? format(start, "d")
      : format(start, englishPattern({ ...parts, year: false }));
  return `${startText} – ${endText}`;
}

/** Largest first: the unit a span of time is told in, and its length. */
const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
  ["second", 1000],
];

/** "3 days ago", "il y a 4 mois", "yesterday": the largest whole unit, rounded. */
export function formatTimeAgo(date: Date, locale: Locale): string {
  const elapsed = date.getTime() - Date.now();
  const [unit, ms] =
    RELATIVE_UNITS.find(([, length]) => -elapsed >= length) ??
    RELATIVE_UNITS[RELATIVE_UNITS.length - 1];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    Math.round(elapsed / ms),
    unit
  );
}
