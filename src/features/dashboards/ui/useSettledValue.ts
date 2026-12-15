import { useEffect, useState } from "react";

/**
 * How long a custom range must stand before the map redraws for it. A date
 * input commits on every keystroke, and the dates on the way to
 * "01/08/2026" ("01/09/2026", with last month's digits still in place) are
 * complete dates of their own; each would be a tile reload.
 */
export const CUSTOM_SETTLE_MS = 400;

/**
 * `value` once it has stood still for `ms`, and a setter that settles a
 * value at once (a custom range that opens on the period already on show
 * has nothing to wait for). Compared by identity, so pass state, not an
 * object built during render.
 */
export function useSettledValue<T>(
  value: T,
  ms: number = CUSTOM_SETTLE_MS
): [T, (next: T) => void] {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, settled, ms]);
  return [settled, setSettled];
}
