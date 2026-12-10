/**
 * Planet's monthly mosaic as the backend's PlanetImageryProvider
 * (project-zeno src/agent/imagery/planet.py) serves it through the GFW
 * tiler: which months exist, and the tiles, id and dates of one month.
 * Mirrors the backend, so change both together.
 */
import { endOfMonth, format, parseISO, subMonths } from "date-fns";

/** The first monthly mosaic (PlanetImageryProvider.START_DATE). */
export const PLANET_FIRST_MONTH = "2020-09";

// A month's mosaic is published on this day of the following month
// (PlanetImageryProvider.PUBLISH_DAY).
const PUBLISH_DAY = 16;

/**
 * The newest published month (YYYY-MM) on `today` (YYYY-MM-DD): last month
 * from the publish day on, the month before until then. Mirrors
 * PlanetImageryProvider.latest_available_month.
 */
export function latestPlanetMonth(today: string): string {
  const date = parseISO(today);
  return format(
    subMonths(date, date.getDate() < PUBLISH_DAY ? 2 : 1),
    "yyyy-MM"
  );
}

export type PlanetMonthState = "ok" | "before_start" | "not_published";

/**
 * Whether a month (YYYY-MM) has a Planet mosaic on `today` (YYYY-MM-DD).
 * Mirrors PlanetImageryProvider.is_before_start_date and
 * is_newer_than_latest_available. YYYY-MM strings sort in date order.
 */
export function planetMonthState(
  month: string,
  today: string
): PlanetMonthState {
  if (month < PLANET_FIRST_MONTH) return "before_start";
  if (month > latestPlanetMonth(today)) return "not_published";
  return "ok";
}

/** The tiler's answer to the status check (PlanetImageryProvider.service_status). */
export type PlanetServiceStatus = "available" | "unavailable" | "error";

/** A status answer that stops the month Edit. */
export type PlanetStatusFailure = Exclude<PlanetServiceStatus, "available">;

/** What the month Edit says when the status check stops it. */
export const PLANET_STATUS_COPY: Record<PlanetStatusFailure, string> = {
  unavailable:
    "Planet imagery is unavailable until next month. Try Sentinel-2 imagery instead.",
  error: "Couldn't reach Planet imagery. Try again soon.",
};

const MONTH_PARAM = /([?&]month=)\d{4}-\d{2}/;

/**
 * The tiles, id and dates of month `month` (YYYY-MM) for a Planet capture
 * whose tiles are `tileUrl`, as PlanetImageryProvider.get_imagery builds
 * them. The month is swapped as text: parsing the URL would escape the
 * `{z}/{x}/{y}` template.
 */
export function planetMonthMosaic(
  tileUrl: string,
  month: string
): { tileUrl: string; mosaicId: string; startDate: string; endDate: string } {
  if (!MONTH_PARAM.test(tileUrl)) {
    throw new Error(`Planet tile URL has no month: ${tileUrl}`);
  }
  const startDate = `${month}-01`;
  return {
    tileUrl: tileUrl.replace(MONTH_PARAM, `$1${month}`),
    // The backend's id, with no area in it: the same month from chat and
    // from the Edit is one layer, and a month that another area's capture
    // already shows is replaced by this area's, as show_planet_imagery does.
    mosaicId: `planet:${month}`,
    startDate,
    endDate: format(endOfMonth(parseISO(startDate)), "yyyy-MM-dd"),
  };
}
