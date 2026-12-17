import { rowsToCsv } from "@/src/shared/lib/csv";
import { todayIso } from "@/src/shared/lib/iso-date";
import type { AlertSubscription } from "../model/alert-subscription";

// The API's field names and codes, with audience and country added, so the
// file reads like the endpoint's JSON. `created_at` gets its UTC zone ("Z").
const CSV_COLUMNS = [
  "subscription_id",
  "dashboard_id",
  "user_id",
  "user_email",
  "audience",
  "aoi_type",
  "aoi_id",
  "country",
  "dataset",
  "created_at",
] as const;

type CsvRow = Record<(typeof CSV_COLUMNS)[number], string | null>;

/** The subscriptions as CSV, one row each in the given order. */
export function subscriptionsToCsv(
  subscriptions: readonly AlertSubscription[]
): string {
  const rows = subscriptions.map(
    (s): CsvRow => ({
      subscription_id: s.id,
      dashboard_id: s.dashboardId,
      user_id: s.userId,
      user_email: s.email,
      audience: s.audience,
      aoi_type: s.aoiType.value,
      aoi_id: s.aoiId,
      country: s.country?.value ?? null,
      dataset: s.dataset.value,
      created_at: s.subscribedAt,
    })
  );
  return rowsToCsv(rows, [...CSV_COLUMNS]);
}

export const subscriptionsCsvFilename = (
  filtered: boolean,
  today = todayIso()
) => `gnw-alert-subscriptions-${filtered ? "filtered-" : ""}${today}.csv`;
