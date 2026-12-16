import { gadmCountryCode } from "@/src/entities/aoi";
import { audienceOf } from "@/src/entities/user";
import type { Option } from "@/src/shared/lib/data-table";
import type { AlertSubscription } from "../model/alert-subscription";
import type { AdminSubscription } from "./schemas";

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

// Ends in "Z" or an offset such as "+02:00".
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * A backend timestamp as an ISO UTC instant. One with no zone is UTC, which
 * `new Date` alone would read as the browser's local time.
 */
const utcInstant = (timestamp: string) =>
  new Date(
    HAS_ZONE.test(timestamp) ? timestamp : `${timestamp}Z`
  ).toISOString();

const labelled = (
  labels: ReadonlyMap<string, string>,
  value: string
): Option => ({ value, label: labels.get(value) ?? value });

export function toAlertSubscription(row: AdminSubscription): AlertSubscription {
  const code =
    row.aoi_type === "admin" ? gadmCountryCode(row.aoi_id) : undefined;
  const subscribedAt = utcInstant(row.created_at);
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
    subscribedAt,
    subscribedOn: subscribedAt.slice(0, 10),
  };
}
