import { activeLocale, type Locale } from "@/src/shared/lib/i18n";

/** Building an `Intl.NumberFormat` is slow and a chart formats hundreds. */
const formats = new Map<string, Intl.NumberFormat>();

/**
 * A number as `locale` writes it: "1,234.5", "1.234,5", "1 234,5". The
 * language on show unless the caller holds one.
 */
export function formatNumber(
  value: number,
  options: Intl.NumberFormatOptions = {},
  locale: Locale = activeLocale()
): string {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    formats.set(key, format);
  }
  return format.format(value);
}

/**
 * Signed, thousands-separated, two significant digits — the design prints
 * every value with an explicit sign so a reader never has to infer direction
 * from colour alone, and rounds hard (`-750`, `+1600`) because every flux
 * figure is a modelled estimate: `+1,694` reads as more certainty than the
 * data has. Shared across the curated LGMS charts (headline, value column,
 * tooltips) so they can never drift apart.
 */
export const formatSigned = (value: number) =>
  formatNumber(value, { maximumSignificantDigits: 2, signDisplay: "always" });

/** A count with thousands separators, for the English-only admin pages. */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A count and its noun: "1 user", "1,400 users". */
export const countLabel = (n: number, one: string, other = `${one}s`) =>
  `${formatCount(n)} ${n === 1 ? one : other}`;
