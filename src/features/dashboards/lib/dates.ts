import {
  format,
  formatDistanceToNowStrict,
  type Locale as DateFnsLocale,
} from "date-fns";
import { es, fr, id, ptBR, zhCN } from "date-fns/locale";
import type { i18n as I18n } from "i18next";

import { DEFAULT_LOCALE, isLocale, type Locale } from "@/src/shared/lib/i18n";

/** The i18n instance's language as a shipped locale (English otherwise). */
export function localeOf(i18n: Pick<I18n, "language">): Locale {
  return isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
}

const DATE_FNS_LOCALES: Record<Exclude<Locale, "en">, DateFnsLocale> = {
  es,
  fr,
  pt: ptBR,
  id,
  zh: zhCN,
};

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
 * A span of days in a locale other than English, which writes each part
 * once where the two ends share it ("5–11 oct.", "10月5日至11日").
 */
export function formatDateSpan(
  start: Date,
  end: Date,
  locale: Exclude<Locale, "en">,
  withYear: boolean
): string {
  return new Intl.DateTimeFormat(
    locale,
    intlDateParts(withYear ? "d MMM yyyy" : "d MMM")
  ).formatRange(start, end);
}

export function updatedLabel(isoDate: string, i18n: I18n): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
    return i18n.t("dashboards.updated.recently");
  }
  const locale = localeOf(i18n);
  const when = formatDistanceToNowStrict(date, {
    addSuffix: true,
    locale: locale === "en" ? undefined : DATE_FNS_LOCALES[locale],
  });
  return i18n.t("dashboards.updated.relative", { when });
}

/**
 * The export's dateline. A calendar date, not `updatedLabel`'s relative one:
 * a PDF outlives "3 days ago".
 */
export function updatedOnLabel(isoDate: string, i18n: I18n): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime()))
    return i18n.t("dashboards.updated.recently");
  return i18n.t("dashboards.updated.on", {
    date: formatDate(date, "d MMMM yyyy", localeOf(i18n)),
  });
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
