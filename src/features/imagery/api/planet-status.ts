import { z } from "zod";
import type { PlanetServiceStatus } from "../model/planet";

// PlanetImageryProvider.STATUS_URL. Public, with CORS `*`, so the browser
// calls it directly.
const PLANET_STATUS_URL =
  "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/status";

// The backend's timeout for the same check.
const STATUS_TIMEOUT_MS = 5000;

const statusBody = z.object({ status: z.enum(["available", "unavailable"]) });

/**
 * Whether the tiler can serve Planet imagery: "unavailable" once the
 * monthly quota is used up, "error" on any failure (network, timeout, HTTP
 * error, an unexpected body). Mirrors PlanetImageryProvider.service_status.
 */
export async function fetchPlanetStatus(): Promise<PlanetServiceStatus> {
  try {
    const response = await fetch(PLANET_STATUS_URL, {
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });
    if (!response.ok) return "error";
    const body = statusBody.safeParse(await response.json());
    return body.success ? body.data.status : "error";
  } catch {
    return "error";
  }
}
