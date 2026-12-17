import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/src/shared/api/api-client";
import {
  restoreEmailSubscriptions,
  setEmailSubscription,
  turnOffAllEmailSubscriptions,
} from "../dashboards";
import { DashboardResponseSchema } from "../schemas";

const mockedFetch = vi.mocked(apiFetch);

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? "OK" : "Error",
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => mockedFetch.mockReset());

describe("turnOffAllEmailSubscriptions", () => {
  it("turns email off in one request and returns the dashboards it changed", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(200, {
        dashboard_ids: ["d1", "d2"],
        datasets: { integrated_alerts: ["d1", "d2"] },
        skipped: [],
      })
    );

    const changed = await turnOffAllEmailSubscriptions();

    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/subscriptions?channel=email",
      expect.objectContaining({ method: "DELETE" })
    );
    expect(changed).toEqual({ integrated_alerts: ["d1", "d2"] });
  });

  it("returns the dashboards per dataset, so Undo can restore each one's own", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(200, {
        dashboard_ids: ["d1", "d2"],
        datasets: { integrated_alerts: ["d1"], viirs: ["d1", "d2"] },
      })
    );

    expect(await turnOffAllEmailSubscriptions()).toEqual({
      integrated_alerts: ["d1"],
      viirs: ["d1", "d2"],
    });
  });

  it("reads a backend without datasets as integrated alerts only", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, { dashboard_ids: ["d1"] }));

    expect(await turnOffAllEmailSubscriptions()).toEqual({
      integrated_alerts: ["d1"],
    });
  });

  it("throws the backend's detail when the request fails", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(500, { detail: "Boom" }));

    await expect(turnOffAllEmailSubscriptions()).rejects.toMatchObject({
      message: "Boom",
      status: 500,
    });
  });
});

describe("restoreEmailSubscriptions", () => {
  it("turns email back on for the given dashboards in one request", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(200, { dashboard_ids: ["d1"], skipped: ["d2"] })
    );

    const result = await restoreEmailSubscriptions({
      integrated_alerts: ["d1", "d2"],
    });

    const [path, init] = mockedFetch.mock.calls[0];
    expect(path).toBe("/api/subscriptions");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      channel: "email",
      datasets: { integrated_alerts: ["d1", "d2"] },
    });
    expect(result).toEqual({ subscribed: ["d1"], skipped: ["d2"] });
  });
});

describe("setEmailSubscription", () => {
  const body = () => JSON.parse(String(mockedFetch.mock.calls[0][1]?.body));

  it("subscribes to integrated alerts by default", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, {}));

    await setEmailSubscription("d1", true);

    expect(mockedFetch.mock.calls[0][0]).toBe(
      "/api/dashboards/d1/subscriptions"
    );
    expect(body()).toEqual({
      datasets: ["integrated_alerts"],
      channels: ["email"],
    });
  });

  it("sends only the fires dataset when asked for it, and none to turn it off", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, {}));

    await setEmailSubscription("d1", false, "viirs");

    expect(body()).toEqual({ datasets: ["viirs"], channels: [] });
  });
});

describe("a dashboard's Fires subscription", () => {
  const dashboard = (extra: object) =>
    DashboardResponseSchema.parse({
      id: "d1",
      user_id: "u1",
      name: "Paraná",
      is_public: false,
      created_at: "2020-01-01T00:00:00Z",
      updated_at: "2020-01-01T00:00:00Z",
      eligible_for_subscription: true,
      ...extra,
    });

  it("reads Fires email and eligibility beside Integrated alerts", () => {
    const parsed = dashboard({
      eligibility: { integrated_alerts: true, viirs: true },
      subscriptions: {
        integrated_alerts: { channels: [] },
        viirs: { channels: ["email"] },
      },
    });

    expect(parsed.subscriptions).toEqual({
      emailEnabled: false,
      firesEmailEnabled: true,
    });
    expect(parsed.eligible_for_viirs_subscription).toBe(true);
  });

  it("never shows Fires email as on when the dashboard is not eligible for it", () => {
    const parsed = dashboard({
      eligibility: { integrated_alerts: true, viirs: false },
      subscriptions: {
        integrated_alerts: { channels: ["email"] },
        viirs: { channels: ["email"] },
      },
    });

    expect(parsed.subscriptions).toEqual({
      emailEnabled: true,
      firesEmailEnabled: false,
    });
  });

  it("reads a backend that does not know Fires as off and not eligible", () => {
    const parsed = dashboard({
      subscriptions: { integrated_alerts: { channels: ["email"] } },
    });

    expect(parsed.subscriptions).toEqual({
      emailEnabled: true,
      firesEmailEnabled: false,
    });
    expect(parsed.eligible_for_viirs_subscription).toBe(false);
  });
});
