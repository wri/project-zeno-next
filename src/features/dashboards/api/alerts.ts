import { z } from "zod";

import type { DateRange } from "@/src/shared/lib/iso-date";
import type {
  AlertsAoi,
  AlertsLandFilter,
  AlertsList,
} from "../lib/alertsWidgets";
import { httpDetail, httpStatus, readJson } from "./http";

/**
 * `POST /api/alerts/list` (project-zeno, PZB-1468): the live rows behind the
 * dashboard alerts widget. Unlike `/api/analyze` it persists nothing, so a
 * fetch can be repeated, cancelled or retried freely.
 *
 * The wire shape below mirrors the backend exactly; `toAlertsList` is the one
 * place it becomes the normalised `AlertsList` the widget reads, and
 * `AlertsListError` the one place any failure — a status code, a network
 * error, a malformed body — becomes user-facing copy.
 */

const WireDateRangeSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
});

const AlertsListRowSchema = z.object({
  alert_date: z.string(),
  high_ha: z.number(),
  highest_ha: z.number(),
  total_ha: z.number(),
  new: z.boolean(),
});

export const AlertsListResponseSchema = z.object({
  // The area's latest alert day in the window, across every tier; null when
  // the window returned no rows.
  data_to: z.string().nullable(),
  // The dataset's latest alert date, which the default window and the new
  // week end on; null when the backend could not read it.
  latest_alert_date: z.string().nullable(),
  start_date: z.string(),
  end_date: z.string(),
  new_week: WireDateRangeSchema,
  total_area_ha: z.number(),
  // Newest first, per the contract.
  rows: z.array(AlertsListRowSchema),
});

export type AlertsListWire = z.infer<typeof AlertsListResponseSchema>;

export function toAlertsList(wire: AlertsListWire): AlertsList {
  const latestAlertDate = wire.latest_alert_date ?? undefined;
  return {
    latestAlertDate,
    // Without the dataset's date the chips count back from the area's latest
    // alert, and without alerts from the window's end.
    anchor: latestAlertDate ?? wire.data_to ?? wire.end_date,
    window: { start: wire.start_date, end: wire.end_date },
    newWeek: { start: wire.new_week.start_date, end: wire.new_week.end_date },
    rows: wire.rows.map((row) => ({
      date: row.alert_date,
      highHa: row.high_ha,
      highestHa: row.highest_ha,
      totalHa: row.total_ha,
      isNew: row.new,
    })),
  };
}

/**
 * Why a list fetch failed, for the widget to word: `unauthenticated` (401),
 * `rejected` (422: an area or a window the backend refuses, final),
 * `unavailable` (502: a failed analytics job, worth a retry) or `unknown`
 * (a network failure, a body the schema rejects — retryable). A 422 and a
 * 502 carry the backend's own user-facing sentence as `detail`.
 */
export type AlertsListErrorKind =
  | "unauthenticated"
  | "rejected"
  | "unavailable"
  | "unknown";

export class AlertsListError extends Error {
  constructor(
    readonly kind: AlertsListErrorKind,
    readonly detail?: string
  ) {
    super(detail ?? kind);
    this.name = "AlertsListError";
  }
}

/** Whether asking again can help: a failed job or an unknown failure, never a refusal. */
export const isRetryable = (kind: AlertsListErrorKind): boolean =>
  kind === "unavailable" || kind === "unknown";

export function toAlertsListError(error: unknown): AlertsListError {
  if (error instanceof AlertsListError) return error;
  switch (httpStatus(error)) {
    case 401:
      return new AlertsListError("unauthenticated");
    case 422:
      return new AlertsListError("rejected", httpDetail(error));
    case 502:
      return new AlertsListError("unavailable", httpDetail(error));
    default:
      return new AlertsListError("unknown");
  }
}

/**
 * The `land_filter` key of an alerts request: the Intersects dropdown's land
 * class. The wire has no value for "any", so the key is left out.
 */
export function landFilterBody(landFilter: AlertsLandFilter) {
  return landFilter === "any" ? {} : { land_filter: landFilter };
}

/**
 * Posts an alerts list request for `aoi` and `range` (the area and dates the
 * two lists share; `extraBody` adds the rest), parses the answer and maps
 * any failure to an `AlertsListError`.
 */
export async function postAlertsList<T>(
  path: string,
  aoi: AlertsAoi,
  range: DateRange | undefined,
  extraBody: Record<string, unknown>,
  parse: (data: unknown) => T
): Promise<T> {
  try {
    const data = await readJson<unknown>(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: aoi.source,
        src_id: aoi.srcId,
        subtype: aoi.subtype,
        ...(range ? { start_date: range.start, end_date: range.end } : {}),
        ...extraBody,
      }),
    });
    return parse(data);
  } catch (error) {
    throw toAlertsListError(error);
  }
}

/**
 * Without a `range` the backend picks the window: the 30 days to the latest
 * alert date. `landFilter` restricts the rows to alerts on that land class.
 */
export function fetchAlertsList(
  aoi: AlertsAoi,
  range: DateRange | undefined,
  landFilter: AlertsLandFilter
): Promise<AlertsList> {
  return postAlertsList(
    "/api/alerts/list",
    aoi,
    range,
    landFilterBody(landFilter),
    (data) => toAlertsList(AlertsListResponseSchema.parse(data))
  );
}
