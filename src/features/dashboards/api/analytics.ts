import { API_CONFIG } from "@/src/shared/config/api";

import { toAlertsFreshness, type AlertsFreshness } from "../lib/alerts-summary";
import { IntegratedAlertsLatestResponseSchema } from "./schemas";

/**
 * How current a dataset's alerts are. A plain `fetch`, not `apiFetch`: the
 * user's token is for the GNW backend only, and this endpoint needs none.
 * No `x-environment` header either: both dates come from the release marker
 * and its admin results, which staging and production share.
 */
async function fetchFreshness(
  dataset: "integrated_alerts" | "viirs_fire_alerts"
): Promise<AlertsFreshness> {
  const res = await fetch(
    `${API_CONFIG.ANALYTICS_API_HOST}/v0/land_change/${dataset}/latest`
  );
  if (!res.ok) {
    throw new Error(`${dataset} latest request failed: ${res.status}`);
  }
  return toAlertsFreshness(
    IntegratedAlertsLatestResponseSchema.parse(await res.json())
  );
}

export const fetchIntegratedAlertsFreshness = () =>
  fetchFreshness("integrated_alerts");

export const fetchFiresFreshness = () => fetchFreshness("viirs_fire_alerts");
