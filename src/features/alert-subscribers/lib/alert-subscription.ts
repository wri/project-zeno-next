import { audienceOf, type Audience } from "@/src/entities/user";
import type { Option } from "@/src/shared/lib/data-table";
import type { AdminSubscription } from "../api/schemas";

// The labels of the values the backend sends today. A value added later
// shows as itself until it gets a label here.
const AOI_TYPE_LABELS = new Map([
  ["admin", "Administrative area"],
  ["protected_area", "Protected area"],
  ["key_biodiversity_area", "Key biodiversity area"],
  ["indigenous_land", "Indigenous land"],
  ["custom", "Custom area"],
  ["concession", "Concession"],
]);

const DATASET_LABELS = new Map([["integrated_alerts", "Integrated alerts"]]);

/** An alert subscription as the page shows, filters, sorts and counts it. */
export interface AlertSubscription {
  id: string;
  dashboardId: string;
  userId: string;
  email: string;
  audience: Audience;
  /** The backend's area type and the label the page shows for it. */
  aoiType: Option;
  aoiId: string;
  /** The ISO3 code of an administrative area's country; null for other areas. */
  country: string | null;
  /** The alerts dataset and the label the page shows for it. */
  dataset: Option;
}

const labelled = (
  labels: ReadonlyMap<string, string>,
  value: string
): Option => ({ value, label: labels.get(value) ?? value });

export function toAlertSubscription(row: AdminSubscription): AlertSubscription {
  return {
    id: row.subscription_id,
    dashboardId: row.dashboard_id,
    userId: row.user_id,
    email: row.user_email,
    audience: audienceOf(row.user_email),
    aoiType: labelled(AOI_TYPE_LABELS, row.aoi_type),
    aoiId: row.aoi_id,
    // A GADM id starts with its country's code: "BRA.1.2_1", or "BRA".
    country: row.aoi_type === "admin" ? row.aoi_id.split(".")[0] : null,
    dataset: labelled(DATASET_LABELS, row.dataset),
  };
}
