import type { QueryClient } from "@tanstack/react-query";

import type { DateRange } from "@/src/shared/lib/iso-date";
import type { AlertsAoi, AlertsLandFilter } from "../lib/alertsWidgets";

export const dashboardKeys = {
  all: ["dashboards"] as const,
  detail: (id: string) => ["dashboards", id] as const,
  analysisTemplates: ["analysis-templates"] as const,
  // Prefix of every alerts summary below. Not under `all`: renames and moves
  // would otherwise re-run an analytics-backed request that they cannot
  // change. Writes that can add or remove a chart invalidate it instead
  // (`invalidateAlertsSummaries`).
  alertsSummaries: ["dashboard-alerts-summary"] as const,
  // `ids` sorted by the caller, so one set of dashboards shares one entry.
  alertsSummary: (ids: readonly string[]) =>
    ["dashboard-alerts-summary", ids] as const,
  // Under the same prefix, so the writes that stale one stale both.
  fireAlertsSummary: (ids: readonly string[]) =>
    ["dashboard-alerts-summary", "fires", ids] as const,
  // One live alerts list per area, fetched window and land filter (the
  // alerts widget); no window is the backend's default.
  alerts: (
    aoi: AlertsAoi,
    range: DateRange | undefined,
    landFilter: AlertsLandFilter
  ) =>
    [
      "dashboard-alerts",
      aoi.source,
      aoi.srcId,
      aoi.subtype,
      range?.start ?? null,
      range?.end ?? null,
      landFilter,
    ] as const,
  // One live fire alerts list per area and fetched window (the fire alerts
  // widget); no window is the backend's default. Its own prefix, so it never
  // shares an entry with the alerts list of the same area, and outside `all`
  // for the same reason as the alerts lists.
  fireAlerts: (aoi: AlertsAoi, range: DateRange | undefined) =>
    [
      "dashboard-fire-alerts",
      aoi.source,
      aoi.srcId,
      aoi.subtype,
      range?.start ?? null,
      range?.end ?? null,
    ] as const,
  // The dataset's own dates, the same for every user and dashboard, so no
  // dashboard write invalidates them.
  alertsFreshness: ["integrated-alerts-freshness"] as const,
  firesFreshness: ["viirs-fire-alerts-freshness"] as const,
  // Mutation keys, not query keys: let any mounted card see a template
  // request that is still in flight for this dashboard. `applyTemplates` is
  // the prefix, for filters that match every surface; `applyTemplate` marks
  // one surface's requests by `source`.
  applyTemplates: (dashboardId: string) =>
    ["apply-analysis-template", dashboardId] as const,
  applyTemplate: (dashboardId: string, source = "any") =>
    [...dashboardKeys.applyTemplates(dashboardId), source] as const,
};

/**
 * The summary reports only dashboards with an integrated alerts chart, so a
 * write that can add or remove a chart (a widget added or deleted, a section
 * deleted with its widgets, a template applied, an agent write) can move a
 * dashboard into or out of it. Every cached summary goes stale, since the
 * list's id set and each detail strip's single id are separate entries; only
 * the mounted ones refetch straight away.
 */
export function invalidateAlertsSummaries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: dashboardKeys.alertsSummaries,
  });
}
