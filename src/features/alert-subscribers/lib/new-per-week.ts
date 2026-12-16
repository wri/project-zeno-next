import {
  shiftIsoDate,
  weekStartIso,
  type DateRange,
} from "@/src/shared/lib/iso-date";
import type { AlertSubscription } from "../model/alert-subscription";
import type { SubscriptionFilters } from "./filter-subscriptions";

/** The subscriptions that started in one week (Monday to Sunday). */
export interface WeekCount extends DateRange {
  count: number;
}

/** What the chart shows. */
export interface WeeklyNew {
  /** The days the chart covers. */
  period: DateRange;
  /**
   * True when "Subscribed from" is not set, so the period starts
   * `DEFAULT_WEEKS` weeks back.
   */
  startsByDefault: boolean;
  /** One or more weeks, oldest first. */
  weeks: WeekCount[];
}

// How many weeks the chart shows when "Subscribed from" is not set.
const DEFAULT_WEEKS = 6;

const earlier = (a: string, b: string) => (a < b ? a : b);
const later = (a: string, b: string) => (a > b ? a : b);

/**
 * New subscriptions per week, with a zero for each week that has none. The
 * period runs from "Subscribed from" (or the last `DEFAULT_WEEKS` weeks) to
 * "Subscribed to" or `today`, whichever is earlier; the first and last week
 * are cut to it. Turning a subscription off deletes it, so the counts are of
 * subscriptions that are still on.
 */
export function newPerWeek(
  subscriptions: readonly AlertSubscription[],
  {
    subscribedFrom,
    subscribedTo,
  }: Pick<SubscriptionFilters, "subscribedFrom" | "subscribedTo">,
  today: string
): WeeklyNew {
  let end = subscribedTo !== null ? earlier(subscribedTo, today) : today;
  const start =
    subscribedFrom ?? shiftIsoDate(weekStartIso(end), -7 * (DEFAULT_WEEKS - 1));
  // A "from" after "to" still shows its own week.
  if (start > end) end = start;

  const counts = new Map<string, number>();
  for (const { subscribedOn } of subscriptions) {
    if (subscribedOn < start || subscribedOn > end) continue;
    const week = weekStartIso(subscribedOn);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }

  const weeks: WeekCount[] = [];
  for (
    let week = weekStartIso(start);
    week <= end;
    week = shiftIsoDate(week, 7)
  ) {
    weeks.push({
      start: later(week, start),
      end: earlier(shiftIsoDate(week, 6), end),
      count: counts.get(week) ?? 0,
    });
  }
  return {
    period: { start, end },
    startsByDefault: subscribedFrom === null,
    weeks,
  };
}
