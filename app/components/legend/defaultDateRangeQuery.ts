import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import type { DateRange } from "@/app/components/legend/legendModel";

const DefaultDateRangeResponseSchema = z.object({
  data: z.object({ start_date: z.string(), end_date: z.string() }),
});

// The tile service caches this answer for an hour, and its range moves once a
// day, so an open legend asks again hourly to keep up with the tiles.
const REFRESH_MS = 60 * 60 * 1000;

/** Read the date range a tile service draws when given no dates. */
async function readDefaultDateRange(url: string): Promise<DateRange> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Default date range request failed: ${res.status}`);
  }
  const { data } = DefaultDateRangeResponseSchema.parse(await res.json());
  return { startDate: data.start_date, endDate: data.end_date };
}

/**
 * Query for the date range a tile service draws when given no dates. On
 * failure the legend shows no dates rather than retrying.
 */
export function defaultDateRangeQuery(url: string) {
  return queryOptions({
    queryKey: ["default-date-range", url],
    queryFn: () => readDefaultDateRange(url),
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}
