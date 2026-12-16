import type { AdminSubscription } from "../../api/schemas";
import { toAlertSubscription } from "../../api/to-alert-subscription";
import type { AlertSubscription } from "../../model/alert-subscription";

/** A wire row; `id` seeds the IDs, the rest can be overridden. */
export const wireRow = (
  id: string,
  overrides: Partial<AdminSubscription> = {}
): AdminSubscription => ({
  subscription_id: `sub-${id}`,
  dashboard_id: `dash-${id}`,
  user_id: `user-${id}`,
  user_email: `${id}@example.org`,
  aoi_type: "admin",
  aoi_id: "BRA.1.2_1",
  dataset: "integrated_alerts",
  created_at: "2026-11-20T14:03:11",
  ...overrides,
});

export const subscription = (
  id: string,
  overrides: Partial<AdminSubscription> = {}
): AlertSubscription => toAlertSubscription(wireRow(id, overrides));
