import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  buildDatesParam,
  formatDateRange,
} from "@/src/shared/lib/format-year-range/format-year-range";
import { ParamChip } from "@/src/shared/ui/ParamChip";

const DefaultDateRangeResponseSchema = z.object({
  data: z.object({ start_date: z.string(), end_date: z.string() }),
});

// The tile service caches this answer for an hour, so asking sooner only repeats it.
const STALE_TIME_MS = 60 * 60 * 1000;

/** Read the date range a tile service draws when given no dates. */
async function readDefaultDateRange(url: string) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Default date range request failed: ${res.status}`);
  }
  return DefaultDateRangeResponseSchema.parse(await res.json()).data;
}

/**
 * Show the DATES chip for tiles whose default date range moves daily, as the
 * tile service reports it. Shows nothing until it answers, or if it fails.
 */
export function DefaultDateRangeChip({ url }: { url: string }) {
  const { data } = useQuery({
    queryKey: ["default-date-range", url],
    queryFn: () => readDefaultDateRange(url),
    staleTime: STALE_TIME_MS,
    retry: false,
  });
  const value = data && formatDateRange(data.start_date, data.end_date);
  if (!value) return null;
  return <ParamChip {...buildDatesParam(value)} colorScheme="purple" />;
}
