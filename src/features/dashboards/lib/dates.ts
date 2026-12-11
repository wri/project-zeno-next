import type { Locale, Message } from "@/src/shared/lib/i18n";
import { formatDate, type DateParts } from "@/src/shared/lib/format-date";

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
function timeAgo(date: Date, locale: Locale): string {
  const elapsed = date.getTime() - Date.now();
  const [unit, ms] =
    RELATIVE_UNITS.find(([, length]) => -elapsed >= length) ??
    RELATIVE_UNITS[RELATIVE_UNITS.length - 1];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    Math.round(elapsed / ms),
    unit
  );
}

export function updatedLabel(isoDate: string, locale: Locale): Message {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
    return { key: "dashboards.updated.recently" };
  }
  return {
    key: "dashboards.updated.relative",
    values: { when: timeAgo(date, locale) },
  };
}

/**
 * The export's dateline. A calendar date, not `updatedLabel`'s relative one:
 * a PDF outlives "3 days ago".
 */
export function updatedOnLabel(isoDate: string, locale: Locale): Message {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()))
    return { key: "dashboards.updated.recently" };
  const parts: DateParts = { month: "long", year: true, order: "day-first" };
  return {
    key: "dashboards.updated.on",
    values: { date: formatDate(date, parts, locale) },
  };
}

/** How long the header shows the "Created just now" pill instead of "Updated …". */
const JUST_CREATED_WINDOW_MS = 10 * 60 * 1000;

/**
 * Whether a dashboard was created recently enough to show the "Created just
 * now" pill (Figma "Dashboard Empty state" frame) instead of the usual
 * updated-label text. `now` is injectable for tests; real callers omit it.
 */
export function wasJustCreated(isoDate: string, now = Date.now()): boolean {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return false;
  const age = now - date.getTime();
  return age >= 0 && age < JUST_CREATED_WINDOW_MS;
}
