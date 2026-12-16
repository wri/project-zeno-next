import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/src/shared/api/api-client";
import { AlertsListError, isRetryable } from "../alerts";
import {
  FireAlertsListResponseSchema,
  fetchFireAlertsList,
  toFireAlertsList,
} from "../fire-alerts";
import { FIRE_ALERTS_LIST_WIRE } from "./fixtures";

const mockedFetch = vi.mocked(apiFetch);

const aoi = {
  source: "gadm",
  srcId: "BRA.16.137_2",
  subtype: "district-county",
  name: "Guarapuava",
};
const range = { start: "2026-06-01", end: "2026-12-13" };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? "OK" : "Error",
    headers: { "Content-Type": "application/json" },
  });
}

const bodyOf = (call: number) =>
  JSON.parse(mockedFetch.mock.calls[call][1]?.body as string);

describe("FireAlertsListResponseSchema", () => {
  it("accepts the contract fixture, keeping only the fields the widget reads", () => {
    const wire = FireAlertsListResponseSchema.parse(FIRE_ALERTS_LIST_WIRE);
    expect(wire).not.toHaveProperty("data_to");
    expect(wire).not.toHaveProperty("total_alert_count");
    expect(wire.rows).toHaveLength(30);
  });

  it("rejects a response without the last complete day", () => {
    const wire: Record<string, unknown> = { ...FIRE_ALERTS_LIST_WIRE };
    delete wire.latest_alert_date;
    expect(FireAlertsListResponseSchema.safeParse(wire).success).toBe(false);
  });
});

describe("toFireAlertsList", () => {
  it("normalises the wire shape and keeps every day, newest first", () => {
    const list = toFireAlertsList(
      FireAlertsListResponseSchema.parse(FIRE_ALERTS_LIST_WIRE)
    );
    expect(list.latestAlertDate).toBe("2026-12-13");
    expect(list.window).toEqual({ start: "2026-11-14", end: "2026-12-13" });
    expect(list.rows[0]).toEqual({
      date: "2026-12-13",
      low: 3,
      nominal: 10,
      high: 2,
      total: 15,
      isNew: true,
    });
    expect(list.rows[1]).toEqual({
      date: "2026-12-12",
      low: 0,
      nominal: 0,
      high: 0,
      total: 0,
      isNew: false,
    });
    expect(list.rows.at(-1)?.date).toBe("2026-11-14");
  });

  it("makes the latest full day the new one, the wire having no new flag", () => {
    const list = toFireAlertsList(
      FireAlertsListResponseSchema.parse(FIRE_ALERTS_LIST_WIRE)
    );
    expect(list.newDay).toEqual({ start: "2026-12-13", end: "2026-12-13" });
    expect(list.rows.filter((row) => row.isNew).map((row) => row.date)).toEqual(
      ["2026-12-13"]
    );
  });

  it("marks no row new when the window ends before the latest full day", () => {
    const list = toFireAlertsList(
      FireAlertsListResponseSchema.parse({
        ...FIRE_ALERTS_LIST_WIRE,
        end_date: "2026-12-12",
        rows: FIRE_ALERTS_LIST_WIRE.rows.slice(1),
      })
    );
    expect(list.newDay).toEqual({ start: "2026-12-13", end: "2026-12-13" });
    expect(list.rows.some((row) => row.isNew)).toBe(false);
  });
});

describe("fetchFireAlertsList", () => {
  // Block body on purpose: `mockReset()` returns the mock, and a function
  // returned from `beforeEach` is run by vitest as the test's teardown.
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it("posts the area and the range, and returns the normalised list", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, FIRE_ALERTS_LIST_WIRE));
    const list = await fetchFireAlertsList(aoi, range);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const [path, init] = mockedFetch.mock.calls[0];
    expect(path).toBe("/api/fire-alerts/list");
    expect(init?.method).toBe("POST");
    // The request is `extra="forbid"`: no land filter, nothing else.
    expect(bodyOf(0)).toEqual({
      source: "gadm",
      src_id: "BRA.16.137_2",
      subtype: "district-county",
      start_date: "2026-06-01",
      end_date: "2026-12-13",
    });
    expect(list.rows).toHaveLength(30);
  });

  it("leaves the period to the backend without a range", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, FIRE_ALERTS_LIST_WIRE));
    await fetchFireAlertsList(aoi, undefined);
    expect(bodyOf(0)).toEqual({
      source: "gadm",
      src_id: "BRA.16.137_2",
      subtype: "district-county",
    });
  });

  it("turns a 502 into a retryable `unavailable` carrying the backend's sentence", async () => {
    const detail =
      "Fire alerts data is unavailable right now. Please try again in a moment.";
    mockedFetch.mockResolvedValue(jsonResponse(502, { detail }));
    const error = await fetchFireAlertsList(aoi, range).catch((e) => e);
    expect(error).toBeInstanceOf(AlertsListError);
    expect(error).toMatchObject({ kind: "unavailable", detail });
    expect(isRetryable(error.kind)).toBe(true);
  });

  it("keeps a 422's reason, final", async () => {
    const detail =
      "The fire alerts list is not available for 'protected-area' areas.";
    mockedFetch.mockResolvedValue(jsonResponse(422, { detail }));
    const error = await fetchFireAlertsList(aoi, range).catch((e) => e);
    expect(error).toMatchObject({ kind: "rejected", detail });
    expect(isRetryable(error.kind)).toBe(false);
  });

  it("marks a 401 as unauthenticated and a body the schema rejects as unknown", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(401, { detail: "Unauthorized" })
    );
    const unauthorized = await fetchFireAlertsList(aoi, range).catch((e) => e);
    expect(unauthorized.kind).toBe("unauthenticated");

    mockedFetch.mockResolvedValue(jsonResponse(200, { rows: "not a list" }));
    const malformed = await fetchFireAlertsList(aoi, range).catch((e) => e);
    expect(malformed).toBeInstanceOf(AlertsListError);
    expect(malformed.kind).toBe("unknown");
  });
});
