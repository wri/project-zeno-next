import {
  format,
  formatDistanceToNowStrict,
  isSameDay,
  type Locale as DateFnsLocale,
} from "date-fns";
import { es, fr, id, ptBR, zhCN } from "date-fns/locale";

import type { Locale, Message } from "@/src/shared/lib/i18n";

const DATE_FNS_LOCALES: Record<Exclude<Locale, "en">, DateFnsLocale> = {
  es,
  fr,
  pt: ptBR,
  id,
  zh: zhCN,
};

/**
 * Which part leads in English: "Nov 15" (the dashboards list and banners) or
 * "15 Nov" (the alerts widget). Other locales always use their own order.
 */
export type DateOrder = "month-first" | "day-first";

function intlDateParts(pattern: string): Intl.DateTimeFormatOptions {
  return {
    day: "numeric",
    month: pattern.includes("MMMM") ? "long" : "short",
    ...(pattern.includes("y") ? { year: "numeric" } : {}),
  };
}

/**
 * A calendar date. English keeps the date-fns `pattern` as designed ("15 Nov
 * 2026", "Nov 15"); every other locale shows the same parts (day, month, and
 * the year when the pattern has one) in its own order and month names.
 */
export function formatDate(
  date: Date,
  pattern: string,
  locale: Locale
): string {
  if (locale === "en") return format(date, pattern);
  return new Intl.DateTimeFormat(locale, intlDateParts(pattern)).format(date);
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
  if (locale !== "en") {
    return new Intl.DateTimeFormat(
      locale,
      intlDateParts(withYear ? "d MMM yyyy" : "d MMM")
    ).formatRange(start, end);
  }
  const [day, dayYear] =
    order === "month-first"
      ? ["MMM d", "MMM d, yyyy"]
      : ["d MMM", "d MMM yyyy"];
  const endText = format(end, withYear ? dayYear : day);
  if (isSameDay(start, end)) return endText;
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (sameMonth && order === "month-first") {
    return `${format(start, day)}–${format(end, withYear ? "d, yyyy" : "d")}`;
  }
  const startText = !sameYear
    ? format(start, withYear ? dayYear : day)
    : format(start, sameMonth ? "d" : day);
  return `${startText} – ${endText}`;
}

export function updatedLabel(isoDate: string, locale: Locale): Message {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
    return { key: "dashboards.updated.recently" };
  }
  const when = formatDistanceToNowStrict(date, {
    addSuffix: true,
    locale: locale === "en" ? undefined : DATE_FNS_LOCALES[locale],
  });
  return { key: "dashboards.updated.relative", values: { when } };
}

/**
 * The export's dateline. A calendar date, not `updatedLabel`'s relative one:
 * a PDF outlives "3 days ago".
 */
export function updatedOnLabel(isoDate: string, locale: Locale): Message {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()))
    return { key: "dashboards.updated.recently" };
  return {
    key: "dashboards.updated.on",
    values: { date: formatDate(date, "d MMMM yyyy", locale) },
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
