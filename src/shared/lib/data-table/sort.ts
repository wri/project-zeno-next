export type SortDirection = "asc" | "desc";

/** The column a table is sorted by, and which way. */
export interface Sort<K extends string> {
  key: K;
  direction: SortDirection;
}

/**
 * A header click: the same column flips, another column starts in
 * `firstDirection` (A to Z unless the column reads better newest first).
 */
export function nextSort<K extends string>(
  current: Sort<K>,
  key: K,
  firstDirection: SortDirection = "asc"
): Sort<K> {
  if (current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: firstDirection };
}
