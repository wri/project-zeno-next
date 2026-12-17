import { useEffect, useState } from "react";

/**
 * `value` once it has stood still for `ms`, and a setter that settles a
 * value at once (for a change with nothing to wait for). Compared by
 * identity, so pass state, not an object built during render.
 */
export function useSettledValue<T>(
  value: T,
  ms: number
): [T, (next: T) => void] {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, settled, ms]);
  return [settled, setSettled];
}
