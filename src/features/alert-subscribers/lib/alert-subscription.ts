import { gadmCountryCode } from "@/src/entities/aoi";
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
  /**
   * The country of an administrative area, as its ISO3 code (value and label
   * alike until the page names countries); absent for other areas.
   */
  country?: Option;
  /** The alerts dataset and the label the page shows for it. */
  dataset: Option;
}

const labelled = (
  labels: ReadonlyMap<string, string>,
  value: string
): Option => ({ value, label: labels.get(value) ?? value });

export function toAlertSubscription(row: AdminSubscription): AlertSubscription {
  const code =
    row.aoi_type === "admin" ? gadmCountryCode(row.aoi_id) : undefined;
  return {
    id: row.subscription_id,
    dashboardId: row.dashboard_id,
    userId: row.user_id,
    email: row.user_email,
    audience: audienceOf(row.user_email),
    aoiType: labelled(AOI_TYPE_LABELS, row.aoi_type),
    aoiId: row.aoi_id,
    ...(code ? { country: { value: code, label: code } } : {}),
    dataset: labelled(DATASET_LABELS, row.dataset),
  };
}
