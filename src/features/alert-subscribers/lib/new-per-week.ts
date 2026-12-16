import { shiftIsoDate, weekStartIso } from "@/src/shared/lib/iso-date";
import type { AlertSubscription } from "../model/alert-subscription";

/** The subscriptions that started in one week (Monday to Sunday). */
export interface WeekCount {
  /** The first and last day counted, `yyyy-MM-dd`. */
  start: string;
  end: string;
  count: number;
}

const earlier = (a: string, b: string) => (a < b ? a : b);
const later = (a: string, b: string) => (a > b ? a : b);

/**
 * New subscriptions per week, from the week of the first one to the week of
 * `until`, with a zero for each week that has none. `from` and `until` cut
 * the first and last week to the days they count. Turning a subscription off
 * deletes it, so the counts are of subscriptions that are still on.
 */
export function newPerWeek(
  subscriptions: readonly AlertSubscription[],
  { from, until }: { from: string | null; until: string }
): WeekCount[] {
  if (subscriptions.length === 0) return [];
  const days = subscriptions.map((s) => s.subscribedOn).sort();
  // A start after `until` (a server clock a little ahead) is still counted.
  const lastDay = later(until, days[days.length - 1]);
  const counts = new Map<string, number>();
  for (const day of days) {
    const week = weekStartIso(day);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }

  const weeks: WeekCount[] = [];
  for (
    let week = weekStartIso(days[0]);
    week <= lastDay;
    week = shiftIsoDate(week, 7)
  ) {
    weeks.push({
      start: from === null ? week : later(week, from),
      end: earlier(shiftIsoDate(week, 6), lastDay),
      count: counts.get(week) ?? 0,
    });
  }
  return weeks;
}
