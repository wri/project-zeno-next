import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPlanetStatus } from "../planet-status";

function stubFetch(response: () => Promise<Response>) {
  const fetchMock = vi.fn(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const json =
  (body: unknown, status = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("fetchPlanetStatus", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["available", "unavailable"] as const)(
    "reports %s from the tiler's status endpoint",
    async (status) => {
      const fetchMock = stubFetch(json({ status }));

      await expect(fetchPlanetStatus()).resolves.toBe(status);
      expect(fetchMock).toHaveBeenCalledWith(
        "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/status",
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    }
  );

  it.each([
    ["an HTTP error", json({ status: "available" }, 503)],
    ["an unknown status", json({ status: "busy" })],
    ["a body with no status", json({})],
    ["a body that is not JSON", () => Promise.resolve(new Response("<html>"))],
    [
      "a network failure",
      () => Promise.reject(new TypeError("Failed to fetch")),
    ],
  ])("reports an error for %s", async (_, response) => {
    stubFetch(response);

    await expect(fetchPlanetStatus()).resolves.toBe("error");
  });
});
