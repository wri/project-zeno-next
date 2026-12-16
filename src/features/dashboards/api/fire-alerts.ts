import { z } from "zod";

import type { DateRange } from "@/src/shared/lib/iso-date";
import type { AlertsAoi } from "../lib/alertsWidgets";
import type { FireAlertsList } from "../lib/fireAlertsWidgets";
import { toAlertsListError } from "./alerts";
import { readJson } from "./http";

/**
 * `POST /api/fire-alerts/list` (project-zeno, PZB-1756): the live rows behind
 * the dashboard fire alerts widget. Like the alerts list it persists nothing,
 * so a fetch can be repeated freely.
 *
 * The schema below holds only the fields the widget reads; `toFireAlertsList`
 * is the one place they become the normalised `FireAlertsList`. Failures
 * share the alerts list's statuses and copy (`toAlertsListError`).
 */

const FireAlertsDaySchema = z.object({
  alert_date: z.string(),
  low: z.number(),
  nominal: z.number(),
  high: z.number(),
  total: z.number(),
});

export const FireAlertsListResponseSchema = z.object({
  // The last complete day in the data; the newest day is left out while it
  // is still filling up.
  latest_alert_date: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  // Every day of the period, newest first, zero days included.
  rows: z.array(FireAlertsDaySchema),
});

export type FireAlertsListWire = z.infer<typeof FireAlertsListResponseSchema>;

export function toFireAlertsList(wire: FireAlertsListWire): FireAlertsList {
  const latest = wire.latest_alert_date;
  return {
    latestAlertDate: latest,
    window: { start: wire.start_date, end: wire.end_date },
    // The wire has no new flag: the data moves daily, so the new detections
    // are the latest full day's, as the daily fires email counts them.
    newDay: { start: latest, end: latest },
    rows: wire.rows.map(({ alert_date, low, nominal, high, total }) => ({
      date: alert_date,
      low,
      nominal,
      high,
      total,
      isNew: alert_date === latest,
    })),
  };
}

/**
 * Without a `range` the backend picks the period: the 30 days to the last
 * complete day. A range is clamped by the backend to the days the data
 * keeps. The request takes no land filter.
 */
export async function fetchFireAlertsList(
  aoi: AlertsAoi,
  range: DateRange | undefined
): Promise<FireAlertsList> {
  try {
    const data = await readJson<unknown>("/api/fire-alerts/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: aoi.source,
        src_id: aoi.srcId,
        subtype: aoi.subtype,
        ...(range ? { start_date: range.start, end_date: range.end } : {}),
      }),
    });
    return toFireAlertsList(FireAlertsListResponseSchema.parse(data));
  } catch (error) {
    throw toAlertsListError(error);
  }
}
