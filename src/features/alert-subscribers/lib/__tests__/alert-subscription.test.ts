import { describe, expect, it } from "vitest";
import { toAlertSubscription } from "../alert-subscription";
import { wireRow } from "./fixtures";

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
      })
    ).toEqual({
      id: "9f0c",
      dashboardId: "4d2e",
      userId: "auth0|123",
      email: "ana@example.org",
      audience: "external",
      aoiType: { value: "admin", label: "Administrative area" },
      aoiId: "BRA.1.2_1",
      country: "BRA",
      dataset: { value: "integrated_alerts", label: "Integrated alerts" },
    });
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

  it.each<[string, string, string | null]>([
    ["admin", "BRA.1.2_1", "BRA"],
    ["admin", "IDN.12_1", "IDN"],
    ["admin", "COD", "COD"],
    ["protected_area", "555512345", null],
    ["key_biodiversity_area", "10042", null],
    ["custom", "8a1f6a2e-58d4-4f7b-9d0b-1c2d3e4f5a6b", null],
    ["concession", "IDN.oil_palm.17", null],
    ["river_basin", "BRA.1", null],
  ])("country of %s area %s is %s", (aoiType, aoiId, country) => {
    expect(
      toAlertSubscription(wireRow("a", { aoi_type: aoiType, aoi_id: aoiId }))
        .country
    ).toBe(country);
  });

  it.each([
    ["ana@wri.org", "internal"],
    ["ana@india.wri.org", "internal"],
    ["ana@gmail.com", "external"],
  ])("audience of %s is %s", (email, audience) => {
    expect(
      toAlertSubscription(wireRow("a", { user_email: email })).audience
    ).toBe(audience);
  });
});
