import { describe, expect, it } from "vitest";
import {
  subscriptionsCsvFilename,
  subscriptionsToCsv,
} from "../subscriptions-csv";
import { subscription } from "./fixtures";

describe("subscriptionsToCsv", () => {
  it("writes the API's codes, with audience, country and a UTC start, one row each", () => {
    expect(
      subscriptionsToCsv([
        subscription("1", { user_email: "ana@wri.org" }),
        subscription("2", {
          aoi_type: "custom",
          aoi_id: "8a1f6a2e",
          dataset: "viirs_fire_alerts",
        }),
      ])
    ).toBe(
      [
        "subscription_id,dashboard_id,user_id,user_email,audience,aoi_type,aoi_id,country,dataset,created_at",
        "sub-1,dash-1,user-1,ana@wri.org,internal,admin,BRA.1.2_1,BRA,integrated_alerts,2026-11-20T14:03:11.000Z",
        "sub-2,dash-2,user-2,2@example.org,external,custom,8a1f6a2e,,viirs_fire_alerts,2026-11-20T14:03:11.000Z",
      ].join("\n")
    );
  });

  it("marks an email that would run as a formula", () => {
    const csv = subscriptionsToCsv([
      subscription("1", { user_email: "=cmd@example.org" }),
    ]);
    expect(csv.split("\n")[1]).toContain(",'=cmd@example.org,");
  });
});

describe("subscriptionsCsvFilename", () => {
  it.each([
    [false, "gnw-alert-subscriptions-2026-12-14.csv"],
    [true, "gnw-alert-subscriptions-filtered-2026-12-14.csv"],
  ])("filtered %s is %s", (filtered, expected) => {
    expect(subscriptionsCsvFilename(filtered, "2026-12-14")).toBe(expected);
  });
});
