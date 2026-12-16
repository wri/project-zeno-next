import { shiftIsoDate, weekStartIso } from "@/src/shared/lib/iso-date";
import type { AlertSubscription } from "../model/alert-subscription";

/** The subscriptions that started in one week (Monday to Sunday). */
export interface WeekCount {
  /** The first and last day counted, `yyyy-MM-dd`. */
  start: string;
  end: string;
  count: number;
}

/** How many weeks the chart shows when "Subscribed from" is not set. */
export const DEFAULT_WEEKS = 6;

const earlier = (a: string, b: string) => (a < b ? a : b);
const later = (a: string, b: string) => (a > b ? a : b);

/**
 * New subscriptions per week from `from` to `until`, with a zero for each
 * week that has none. With no `from`, the last `DEFAULT_WEEKS` weeks to
 * `until`. `from` and `until` cut the first and last week to the days they
 * count. Turning a subscription off deletes it, so the counts are of
 * subscriptions that are still on.
 */
export function newPerWeek(
  subscriptions: readonly AlertSubscription[],
  { from, until }: { from: string | null; until: string }
): WeekCount[] {
  const first =
    from ?? shiftIsoDate(weekStartIso(until), -7 * (DEFAULT_WEEKS - 1));
  const days = subscriptions
    .map((s) => s.subscribedOn)
    .filter((day) => day >= first);
  // A start after `until` (a server clock a little ahead) is still counted.
  const last = days.reduce(later, later(until, first));
  const counts = new Map<string, number>();
  for (const day of days) {
    const week = weekStartIso(day);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }

  const weeks: WeekCount[] = [];
  for (
    let week = weekStartIso(first);
    week <= last;
    week = shiftIsoDate(week, 7)
  ) {
    weeks.push({
      start: later(week, first),
      end: earlier(shiftIsoDate(week, 6), last),
      count: counts.get(week) ?? 0,
    });
  }
  return weeks;
}
