import { format, isSameDay } from "date-fns";

/**
 * When a list loaded, in local time, with the day when it isn't today:
 * "2:41 PM", "Nov 22, 2:41 PM".
 */
export const formatLoadedAt = (loadedAt: number, now: number = Date.now()) =>
  format(loadedAt, isSameDay(loadedAt, now) ? "h:mm a" : "MMM d, h:mm a");
