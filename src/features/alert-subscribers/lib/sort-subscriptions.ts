import type { Sort, SortDirection } from "@/src/shared/lib/data-table";
import type { AlertSubscription } from "../model/alert-subscription";

export type SortKey = "email" | "aoiType" | "dataset" | "subscribed";

/** Newest subscriptions first. */
export const DEFAULT_SORT: Sort<SortKey> = {
  key: "subscribed",
  direction: "desc",
};

/** A column's first sort on click: dates newest first, text A to Z. */
export const firstDirection = (key: SortKey): SortDirection =>
  key === "subscribed" ? "desc" : "asc";

type Compare = (a: AlertSubscription, b: AlertSubscription) => number;

// Area types and datasets sort by the label the table shows. The ISO
// instants all have one form, so they sort as text.
const COMPARE: Record<SortKey, Compare> = {
  email: (a, b) => a.email.localeCompare(b.email),
  aoiType: (a, b) => a.aoiType.label.localeCompare(b.aoiType.label),
  dataset: (a, b) => a.dataset.label.localeCompare(b.dataset.label),
  subscribed: (a, b) => a.subscribedAt.localeCompare(b.subscribedAt),
};

/**
 * A sorted copy. Ties sort by email A to Z, so one subscriber's rows stay
 * together; rows that tie on that too keep their order (oldest first).
 */
export function sortSubscriptions(
  subscriptions: readonly AlertSubscription[],
  { key, direction }: Sort<SortKey>
): AlertSubscription[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...subscriptions].sort(
    (a, b) => sign * COMPARE[key](a, b) || COMPARE.email(a, b)
  );
}
