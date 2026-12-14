import type { Option } from "@/src/shared/lib/data-table";
import type { AlertSubscription } from "./alert-subscription";

export const TOP_COUNTRIES = 5;

/** How many subscriptions have one value of a field. */
export interface Tally extends Option {
  count: number;
}

/** The figures above the table, for the subscriptions they are given. */
export interface SubscriptionSummary {
  subscriptions: number;
  subscribers: number;
  internalSubscribers: number;
  externalSubscribers: number;
  dashboards: number;
  /** Subscriptions per subscriber: 0 when there are none. */
  averagePerSubscriber: number;
  maxPerSubscriber: number;
  byDataset: Tally[];
  byAoiType: Tally[];
  /** The countries of administrative areas, the five with most subscriptions. */
  topCountries: Tally[];
}

/** One tally per value, most subscriptions first, ties by label. */
function tally(values: readonly Option[]): Tally[] {
  const tallies = new Map<string, Tally>();
  for (const { value, label } of values) {
    const found = tallies.get(value);
    if (found) found.count += 1;
    else tallies.set(value, { value, label, count: 1 });
  }
  return [...tallies.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  );
}

/** Subscribers are counted by user ID. */
export function summarize(
  subscriptions: readonly AlertSubscription[]
): SubscriptionSummary {
  const perSubscriber = new Map<string, number>();
  const internal = new Set<string>();
  for (const s of subscriptions) {
    perSubscriber.set(s.userId, (perSubscriber.get(s.userId) ?? 0) + 1);
    if (s.audience === "internal") internal.add(s.userId);
  }
  const subscribers = perSubscriber.size;

  return {
    subscriptions: subscriptions.length,
    subscribers,
    internalSubscribers: internal.size,
    externalSubscribers: subscribers - internal.size,
    dashboards: new Set(subscriptions.map((s) => s.dashboardId)).size,
    averagePerSubscriber:
      subscribers === 0 ? 0 : subscriptions.length / subscribers,
    maxPerSubscriber: [...perSubscriber.values()].reduce(
      (max, n) => Math.max(max, n),
      0
    ),
    byDataset: tally(subscriptions.map((s) => s.dataset)),
    byAoiType: tally(subscriptions.map((s) => s.aoiType)),
    topCountries: tally(
      subscriptions.flatMap((s) =>
        s.country === null ? [] : [{ value: s.country, label: s.country }]
      )
    ).slice(0, TOP_COUNTRIES),
  };
}
