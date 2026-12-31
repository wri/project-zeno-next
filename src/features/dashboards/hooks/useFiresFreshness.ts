import { useQuery } from "@tanstack/react-query";

import { fetchFiresFreshness } from "../api/analytics";
import { dashboardKeys } from "../api/query-keys";

const STALE_TIME_MS = 60 * 60 * 1000;

/**
 * The VIIRS fire alerts' newest detection and release dates, as
 * `useIntegratedAlertsFreshness`. Disabled until something shows them.
 */
export function useFiresFreshness(enabled: boolean) {
  return useQuery({
    queryKey: dashboardKeys.firesFreshness,
    queryFn: fetchFiresFreshness,
    enabled,
    staleTime: STALE_TIME_MS,
    gcTime: STALE_TIME_MS,
    retry: false,
  });
}
