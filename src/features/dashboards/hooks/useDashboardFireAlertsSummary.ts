import { useQuery } from "@tanstack/react-query";

import { fetchDashboardFireAlertsSummary } from "../api/dashboards";
import { dashboardKeys } from "../api/query-keys";
import { SUMMARY_QUERY_OPTIONS } from "./useDashboardAlertsSummary";

/** New VIIRS fire alerts for the given dashboards, when `enabled`. */
export function useDashboardFireAlertsSummary(
  dashboardIds: string[],
  enabled: boolean
) {
  const ids = [...dashboardIds].sort();

  return useQuery({
    queryKey: dashboardKeys.fireAlertsSummary(ids),
    queryFn: () => fetchDashboardFireAlertsSummary(ids),
    enabled: enabled && ids.length > 0,
    ...SUMMARY_QUERY_OPTIONS,
  });
}
