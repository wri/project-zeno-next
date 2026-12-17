import { parseISO } from "date-fns";
import { formatDate, formatDateSpan } from "@/src/shared/lib/format-date";

// The superuser pages are in English only. `parseISO` reads a `yyyy-MM-dd`
// day as local midnight, so the day shown is the day given.

/** A `yyyy-MM-dd` day as "Nov 20, 2026". */
export const formatDay = (day: string) =>
  formatDate(
    parseISO(day),
    { month: "short", year: true, order: "month-first" },
    "en"
  );

/** A `yyyy-MM-dd` day as "Nov 20", for a chart axis. */
export const formatShortDay = (day: string) =>
  formatDate(
    parseISO(day),
    { month: "short", year: false, order: "month-first" },
    "en"
  );

/** Two `yyyy-MM-dd` days as "Dec 14–20, 2026" or "Nov 30 – Dec 6, 2026". */
export const formatDaySpan = (start: string, end: string) =>
  formatDateSpan(parseISO(start), parseISO(end), "en", {
    withYear: true,
    order: "month-first",
  });

/** An ISO UTC instant's time of day as "14:03 UTC". */
export const formatUtcTime = (instant: string) =>
  `${instant.slice(11, 16)} UTC`;
