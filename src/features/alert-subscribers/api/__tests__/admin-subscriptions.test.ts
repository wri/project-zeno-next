import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { fetchAdminSubscriptions } from "../admin-subscriptions";

const mockedFetch = vi.mocked(apiFetch);

const row = {
  subscription_id: "9f0c",
  dashboard_id: "4d2e",
  user_id: "auth0|123",
  user_email: "ana@example.org",
  aoi_type: "admin",
  aoi_id: "BRA.1.2_1",
  dataset: "integrated_alerts",
};

const respond = (body: unknown, status = 200) =>
  mockedFetch.mockResolvedValue(
    new Response(JSON.stringify(body), { status, statusText: "Forbidden" })
  );

describe("fetchAdminSubscriptions", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it("asks for every subscription and returns the rows", async () => {
    respond([row]);
    await expect(fetchAdminSubscriptions()).resolves.toEqual([row]);
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/subscriptions", {
      signal: undefined,
    });
  });

  it("takes values the page has no label for", async () => {
    const fires = { ...row, aoi_type: "river_basin", dataset: "viirs" };
    respond([fires]);
    await expect(fetchAdminSubscriptions()).resolves.toEqual([fires]);
  });

  it("ignores fields the backend adds", async () => {
    respond([{ ...row, created_at: "2026-12-01T10:00:00Z" }]);
    await expect(fetchAdminSubscriptions()).resolves.toEqual([row]);
  });

  it.each([
    [
      "a missing field",
      Object.fromEntries(Object.entries(row).filter(([k]) => k !== "aoi_id")),
    ],
    ["a null field", { ...row, user_email: null }],
  ])("rejects a row with %s", async (_, bad) => {
    respond([bad]);
    await expect(fetchAdminSubscriptions()).rejects.toThrow();
  });

  it("throws the server's reason for a non-superuser", async () => {
    respond({ detail: "Superuser access required" }, 403);
    await expect(fetchAdminSubscriptions()).rejects.toThrow(
      "Superuser access required"
    );
  });
});
