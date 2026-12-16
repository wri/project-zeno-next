/**
 * Day arithmetic on ISO `YYYY-MM-DD` strings that stays timezone-free.
 * `new Date(iso)` parses as UTC midnight, so reading it back through local
 * getters west of UTC loses a day; everything here goes through `Date.UTC`
 * and the UTC slice of `toISOString`, never a `Date`'s local accessors.
 */

/** An inclusive period of ISO `YYYY-MM-DD` dates. */
export interface DateRange {
  start: string;
  end: string;
}

const DAY_MS = 86_400_000;

function utcMillis(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function toIso(millis: number): string {
  return new Date(millis).toISOString().slice(0, 10);
}

/** `iso` moved by `days` (negative for earlier). */
export function shiftIsoDate(iso: string, days: number): string {
  return toIso(utcMillis(iso) + days * DAY_MS);
}

/** Whole days from `start` to `end`: negative when `end` comes first. */
export function daysBetweenIso(start: string, end: string): number {
  return Math.round((utcMillis(end) - utcMillis(start)) / DAY_MS);
}

/** The Monday that starts the week of `iso`. */
export function weekStartIso(iso: string): string {
  const mondayOffset = (new Date(utcMillis(iso)).getUTCDay() + 6) % 7;
  return shiftIsoDate(iso, -mondayOffset);
}

/** Today as an ISO date in UTC. `now` is injectable for tests. */
export function todayIso(now: number = Date.now()): string {
  return toIso(now);
}

// Ends in "Z" or an offset such as "+02:00".
const HAS_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * A backend timestamp as an ISO UTC instant. The backend stores times in
 * UTC and sends most with no zone. One with no zone is read as UTC, which
 * `new Date` alone would read as the browser's local time.
 */
export function utcInstant(timestamp: string): string {
  return new Date(
    HAS_ZONE.test(timestamp) ? timestamp : `${timestamp}Z`
  ).toISOString();
}
