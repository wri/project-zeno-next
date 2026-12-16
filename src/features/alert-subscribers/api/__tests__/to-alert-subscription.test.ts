import { describe, expect, it } from "vitest";
import { toAlertSubscription } from "../to-alert-subscription";
import { wireRow } from "../../lib/__tests__/fixtures";

describe("toAlertSubscription", () => {
  it("maps every field to the page's names", () => {
    expect(
      toAlertSubscription({
        subscription_id: "9f0c",
        dashboard_id: "4d2e",
        user_id: "auth0|123",
        user_email: "ana@example.org",
        aoi_type: "admin",
        aoi_id: "BRA.1.2_1",
        dataset: "integrated_alerts",
        created_at: "2026-11-20T14:03:11.123456",
      })
    ).toEqual({
      id: "9f0c",
      dashboardId: "4d2e",
      userId: "auth0|123",
      email: "ana@example.org",
      audience: "external",
      aoiType: { value: "admin", label: "Administrative area" },
      aoiId: "BRA.1.2_1",
      country: { value: "BRA", label: "BRA" },
      dataset: { value: "integrated_alerts", label: "Integrated alerts" },
      subscribedAt: "2026-11-20T14:03:11.123Z",
      subscribedOn: "2026-11-20",
    });
  });

  it.each([
    // The backend sends UTC with no zone: not the browser's local time.
    ["2026-11-20T23:59:59", "2026-11-20T23:59:59.000Z", "2026-11-20"],
    ["2026-11-20T00:00:00", "2026-11-20T00:00:00.000Z", "2026-11-20"],
    ["2026-11-20T14:03:11Z", "2026-11-20T14:03:11.000Z", "2026-11-20"],
    // A zone, if the backend adds one, moves the instant to UTC.
    ["2026-11-21T01:30:00+02:00", "2026-11-20T23:30:00.000Z", "2026-11-20"],
    ["2026-11-20T22:30:00-0300", "2026-11-21T01:30:00.000Z", "2026-11-21"],
  ])("reads created_at %s as %s", (createdAt, at, on) => {
    const s = toAlertSubscription(wireRow("a", { created_at: createdAt }));
    expect(s.subscribedAt).toBe(at);
    expect(s.subscribedOn).toBe(on);
  });

  it.each([
    ["admin", "Administrative area"],
    ["protected_area", "Protected area"],
    ["key_biodiversity_area", "Key biodiversity area"],
    ["indigenous_land", "Indigenous land"],
    ["custom", "Custom area"],
    ["concession", "Concession"],
    // A type the backend adds later shows as itself.
    ["river_basin", "river_basin"],
    // Not a label from the object prototype.
    ["constructor", "constructor"],
  ])("labels area type %s as %s", (aoiType, label) => {
    expect(
      toAlertSubscription(wireRow("a", { aoi_type: aoiType })).aoiType
    ).toEqual({ value: aoiType, label });
  });

  it.each([
    ["integrated_alerts", "Integrated alerts"],
    ["viirs_fire_alerts", "viirs_fire_alerts"],
  ])("labels dataset %s as %s", (dataset, label) => {
    expect(toAlertSubscription(wireRow("a", { dataset })).dataset).toEqual({
      value: dataset,
      label,
    });
  });

  it.each<[string, string, string | undefined]>([
    ["admin", "BRA.1.2_1", "BRA"],
    ["admin", "IDN.12_1", "IDN"],
    ["admin", "COD", "COD"],
    ["protected_area", "555512345", undefined],
    ["key_biodiversity_area", "10042", undefined],
    ["custom", "8a1f6a2e-58d4-4f7b-9d0b-1c2d3e4f5a6b", undefined],
    ["concession", "IDN.oil_palm.17", undefined],
    ["river_basin", "BRA.1", undefined],
  ])("country of %s area %s is %s", (aoiType, aoiId, country) => {
    expect(
      toAlertSubscription(wireRow("a", { aoi_type: aoiType, aoi_id: aoiId }))
        .country?.value
    ).toBe(country);
  });

  // The audience rules are tested with `audienceOf`; this checks the wiring.
  it("sets the audience from the email", () => {
    expect(
      toAlertSubscription(wireRow("a", { user_email: "ana@wri.org" })).audience
    ).toBe("internal");
  });
});
