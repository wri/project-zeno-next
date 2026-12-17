import type { Option } from "@/src/shared/lib/data-table";
import { daysBetweenIso, todayIso } from "@/src/shared/lib/iso-date";
import type { AlertSubscription } from "../model/alert-subscription";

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
  /** Started in the last 7 or 30 days, today included. */
  newLast7Days: number;
  newLast30Days: number;
  /** Days since the start, in whole UTC days: 0 when there are none. */
  medianAgeDays: number;
  oldestAgeDays: number;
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

/** The middle value, or the mean of the two middle values; 0 for none. */
function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * The day the page counts to: the later of today and the newest start. A
 * server clock a little ahead can date a start after the browser's today;
 * taking the later day keeps every start on or before it, so no age is
 * negative and no week is dropped.
 */
export function asOfDay(
  subscriptions: readonly AlertSubscription[],
  now: number
): string {
  return subscriptions.reduce(
    (day, s) => (s.subscribedOn > day ? s.subscribedOn : day),
    todayIso(now)
  );
}

/**
 * Subscribers are counted by user ID. Ages count from the UTC day a
 * subscription started to `today`, also a UTC day.
 */
export function summarize(
  subscriptions: readonly AlertSubscription[],
  today: string
): SubscriptionSummary {
  const perSubscriber = new Map<string, number>();
  const internal = new Set<string>();
  for (const s of subscriptions) {
    perSubscriber.set(s.userId, (perSubscriber.get(s.userId) ?? 0) + 1);
    if (s.audience === "internal") internal.add(s.userId);
  }
  const subscribers = perSubscriber.size;
  const ages = subscriptions.map((s) => daysBetweenIso(s.subscribedOn, today));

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
    newLast7Days: ages.filter((a) => a < 7).length,
    newLast30Days: ages.filter((a) => a < 30).length,
    medianAgeDays: median(ages),
    oldestAgeDays: ages.reduce((max, n) => Math.max(max, n), 0),
    byDataset: tally(subscriptions.map((s) => s.dataset)),
    byAoiType: tally(subscriptions.map((s) => s.aoiType)),
    topCountries: tally(subscriptions.flatMap((s) => s.country ?? [])).slice(
      0,
      TOP_COUNTRIES
    ),
  };
}
