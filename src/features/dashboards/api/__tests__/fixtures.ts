import type { AlertsAoi } from "../../lib/alertsWidgets";
import type { AlertsListWire } from "../alerts";

/** A fetch `Response` with a JSON body, as `apiFetch` resolves one. */
export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? "OK" : "Error",
    headers: { "Content-Type": "application/json" },
  });
}

/** The area every alerts and fire alerts fixture is for, as the lists take it. */
export const GUARAPUAVA_AOI: AlertsAoi = {
  source: "gadm",
  srcId: "BRA.16.137_2",
  subtype: "district-county",
  name: "Guarapuava",
};

/**
 * A `POST /api/alerts/list` response shaped exactly as project-zeno sends it
 * (PZB-1468) for a request without dates: the 30 days to the dataset's
 * latest alert date (16 Oct) for Guarapuava, rows newest first, the 7 days
 * ending on that date flagged `new`, one day with no high-confidence area
 * and one with no highest. Shared by the API, list and widget tests.
 */
export const ALERTS_LIST_WIRE: AlertsListWire = {
  data_to: "2026-10-16",
  latest_alert_date: "2026-10-16",
  start_date: "2026-09-16",
  end_date: "2026-10-16",
  new_week: { start_date: "2026-10-10", end_date: "2026-10-16" },
  total_area_ha: 105.7,
  rows: [
    {
      alert_date: "2026-10-16",
      high_ha: 4.2,
      highest_ha: 0.8,
      total_ha: 5.0,
      new: true,
    },
    {
      alert_date: "2026-10-15",
      high_ha: 2.1,
      highest_ha: 0,
      total_ha: 2.1,
      new: true,
    },
    {
      alert_date: "2026-10-14",
      high_ha: 0,
      highest_ha: 1.6,
      total_ha: 1.6,
      new: true,
    },
    {
      alert_date: "2026-10-12",
      high_ha: 9.3,
      highest_ha: 2.2,
      total_ha: 11.5,
      new: true,
    },
    {
      alert_date: "2026-10-10",
      high_ha: 12.5,
      highest_ha: 3.0,
      total_ha: 15.5,
      new: true,
    },
    {
      alert_date: "2026-10-09",
      high_ha: 6.4,
      highest_ha: 1.1,
      total_ha: 7.5,
      new: false,
    },
    {
      alert_date: "2026-10-07",
      high_ha: 3.3,
      highest_ha: 0.6,
      total_ha: 3.9,
      new: false,
    },
    {
      alert_date: "2026-10-05",
      high_ha: 18.0,
      highest_ha: 4.4,
      total_ha: 22.4,
      new: false,
    },
    {
      alert_date: "2026-10-04",
      high_ha: 1.2,
      highest_ha: 0.3,
      total_ha: 1.5,
      new: false,
    },
    {
      alert_date: "2026-10-01",
      high_ha: 7.7,
      highest_ha: 2.0,
      total_ha: 9.7,
      new: false,
    },
    {
      alert_date: "2026-09-28",
      high_ha: 5.5,
      highest_ha: 0.9,
      total_ha: 6.4,
      new: false,
    },
    {
      alert_date: "2026-09-24",
      high_ha: 2.8,
      highest_ha: 0.4,
      total_ha: 3.2,
      new: false,
    },
    {
      alert_date: "2026-09-20",
      high_ha: 11.1,
      highest_ha: 3.3,
      total_ha: 14.4,
      new: false,
    },
    {
      alert_date: "2026-09-18",
      high_ha: 0.9,
      highest_ha: 0.1,
      total_ha: 1.0,
      new: false,
    },
  ],
};

export const ALERTS_TILE_URL =
  "https://tiles.globalforestwatch.org/gfw_integrated_dist_alerts/latest/dynamic/{z}/{x}/{y}.png?render_type=true_color&start_date=2026-09-16&end_date=2026-10-16";

/**
 * A `widget_type: "alerts"` config as the `nrt-monitoring` template writes
 * it: the area identity plus the alerts layer snapshot a map widget carries
 * (`widget_configs.dataset_config`).
 */
export const ALERTS_WIDGET_CONFIG: Record<string, unknown> = {
  alerts: {
    aoi: {
      source: "gadm",
      src_id: "BRA.16.137_2",
      subtype: "district-county",
      name: "Guarapuava",
    },
    days: 30,
  },
  dataset: {
    dataset_id: 11,
    dataset_name: "Integrated alerts",
    tile_url: ALERTS_TILE_URL,
    context_layer: null,
    selected_layer: null,
    // The catalogue's SBTN tiles for the Intersects choices; the backend
    // leaves `context_layer` null so nothing is drawn by default.
    context_layers: [
      {
        name: "natural_lands",
        tile_url:
          "https://eoapi.example.org/raster/collections/natural-lands/tiles/{z}/{x}/{y}.png?classes=all",
      },
      {
        name: "natural_forests",
        tile_url:
          "https://eoapi.example.org/raster/collections/natural-lands/tiles/{z}/{x}/{y}.png?classes=forest",
      },
    ],
    parameters: null,
    layers: [{ name: "Integrated alerts", tile_url: ALERTS_TILE_URL }],
    start_date: "2026-09-16",
    end_date: "2026-10-16",
  },
};

/**
 * A `POST /api/fire-alerts/list` response shaped exactly as project-zeno
 * sends it (PZB-1756, #954) for a request without dates: the 30 days to the
 * last complete day (13 Dec) for Guarapuava, every day newest first, the
 * quiet days at zero. All confidence levels: 150 detections on 17 days; the
 * new day (13 Dec), 15. High only: 30 on 13 days; the new day, 2.
 */
export const FIRE_ALERTS_LIST_WIRE = {
  data_to: "2026-12-13",
  latest_alert_date: "2026-12-13",
  start_date: "2026-11-14",
  end_date: "2026-12-13",
  total_alert_count: 150,
  rows: [
    { alert_date: "2026-12-13", low: 3, nominal: 10, high: 2, total: 15 },
    { alert_date: "2026-12-12", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-12-11", low: 1, nominal: 4, high: 0, total: 5 },
    { alert_date: "2026-12-10", low: 0, nominal: 2, high: 1, total: 3 },
    { alert_date: "2026-12-09", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-12-08", low: 5, nominal: 20, high: 6, total: 31 },
    { alert_date: "2026-12-07", low: 2, nominal: 3, high: 0, total: 5 },
    { alert_date: "2026-12-06", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-12-05", low: 0, nominal: 1, high: 0, total: 1 },
    { alert_date: "2026-12-04", low: 4, nominal: 9, high: 3, total: 16 },
    { alert_date: "2026-12-03", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-12-02", low: 1, nominal: 1, high: 1, total: 3 },
    { alert_date: "2026-12-01", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-30", low: 2, nominal: 5, high: 4, total: 11 },
    { alert_date: "2026-11-29", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-28", low: 2, nominal: 6, high: 2, total: 10 },
    { alert_date: "2026-11-27", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-26", low: 1, nominal: 3, high: 1, total: 5 },
    { alert_date: "2026-11-25", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-24", low: 3, nominal: 8, high: 4, total: 15 },
    { alert_date: "2026-11-23", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-22", low: 0, nominal: 2, high: 0, total: 2 },
    { alert_date: "2026-11-21", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-20", low: 1, nominal: 5, high: 2, total: 8 },
    { alert_date: "2026-11-19", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-18", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-17", low: 2, nominal: 4, high: 1, total: 7 },
    { alert_date: "2026-11-16", low: 0, nominal: 0, high: 0, total: 0 },
    { alert_date: "2026-11-15", low: 1, nominal: 1, high: 1, total: 3 },
    { alert_date: "2026-11-14", low: 2, nominal: 6, high: 2, total: 10 },
  ],
};

export const FIRE_ALERTS_TILE_URL =
  "https://tiles.globalforestwatch.org/nasa_viirs_fire_alerts/datashader/dynamic/{z}/{x}/{y}.png";

/**
 * A `widget_type: "fire_alerts"` config as the `fires-nrt-monitoring`
 * template writes it: the alerts config shape with the VIIRS layer snapshot,
 * whose tile URL carries no dates and which has no land layers.
 */
export const FIRE_ALERTS_WIDGET_CONFIG: Record<string, unknown> = {
  alerts: ALERTS_WIDGET_CONFIG.alerts,
  dataset: {
    dataset_id: 13,
    dataset_name: "VIIRS fire alerts",
    tile_url: FIRE_ALERTS_TILE_URL,
    context_layer: null,
    selected_layer: null,
    context_layers: [],
    parameters: null,
    layers: null,
    start_date: "2026-11-14",
    end_date: "2026-12-13",
  },
};
