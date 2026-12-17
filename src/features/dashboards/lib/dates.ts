import type { Locale, Message } from "@/src/shared/lib/i18n";
import {
  formatDate,
  formatTimeAgo,
  type DateParts,
} from "@/src/shared/lib/format-date";

export function updatedLabel(isoDate: string, locale: Locale): Message {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
    return { key: "dashboards.updated.recently" };
  }
  return {
    key: "dashboards.updated.relative",
    values: { when: formatTimeAgo(date, locale) },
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
