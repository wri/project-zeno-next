import { placeMeta } from "@/src/entities/aoi";

import type { Dashboard } from "../api/schemas";

/** One dashboard on the subscriptions page. */
export interface SubscriptionRow {
  id: string;
  name: string;
  /** The area's kind, e.g. "State or province · BRA". */
  area: string;
  emailOn: boolean;
  /** Whether email can be turned on: the dashboard has an integrated alerts widget. */
  eligible: boolean;
}

/**
 * Whether the dashboard's alert email is on, as every surface shows it: only
 * while the dashboard is eligible. Email on a dashboard that is not eligible
 * is never stored, so a stored "on" there is shown off.
 */
export function isEmailOn(dashboard: Dashboard): boolean {
  return (
    dashboard.eligible_for_subscription &&
    !!dashboard.subscriptions?.emailEnabled
  );
}

/**
 * The page's rows: the dashboards whose subscription state the backend sent,
 * which it does for their owner only.
 */
export function toSubscriptionRows(dashboards: Dashboard[]): SubscriptionRow[] {
  return dashboards.flatMap((dashboard) => {
    if (!dashboard.subscriptions) return [];
    const aoi = dashboard.aois[0];
    return {
      id: dashboard.id,
      name: dashboard.name,
      area: aoi ? placeMeta(aoi) : "",
      emailOn: isEmailOn(dashboard),
      eligible: dashboard.eligible_for_subscription,
    };
  });
}

export const hasEmailOn = (rows: SubscriptionRow[]): boolean =>
  rows.some((row) => row.emailOn);
