/**
 * Signed, thousands-separated, two significant digits — the design prints
 * every value with an explicit sign so a reader never has to infer direction
 * from colour alone, and rounds hard (`-750`, `+1600`) because every flux
 * figure is a modelled estimate: `+1,694` reads as more certainty than the
 * data has. Shared across the curated LGMS charts (headline, value column,
 * tooltips) so they can never drift apart.
 */
export const signed = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 2,
  signDisplay: "always",
});

/** A count with thousands separators: "1,400". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A count and its noun: "1 user", "1,400 users". */
export const countLabel = (n: number, one: string, other = `${one}s`) =>
  `${formatCount(n)} ${n === 1 ? one : other}`;
