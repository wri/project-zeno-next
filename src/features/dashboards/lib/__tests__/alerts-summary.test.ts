import { describe, expect, it } from "vitest";

import { createI18n, type Locale, type Message } from "@/src/shared/lib/i18n";
import { IntegratedAlertsLatestResponseSchema } from "../../api/schemas";
import {
  alertsStripAction,
  awaitingPeriodData,
  countWithNewAlerts,
  newAlertSources,
  overallPeriod,
  formatAlertArea,
  formatDataUpdated,
  formatFreshness,
  formatPeriodRange,
  hasNewAlerts,
  toAlertsFreshness,
  toAlertsSummary,
  withFireAlerts,
} from "../alerts-summary";

/** A helper's message as a reader of `locale` sees it. */
const read = (message: Message | undefined, locale: Locale = "en") =>
  message && createI18n(locale).t(message.key, message.values);

const wire = {
  start_date: "2026-10-05",
  end_date: "2026-10-11",
  dashboards: {
    parana: { integrated_alerts: 1457.83, errors: {} },
    quiet: { integrated_alerts: 0, errors: {} },
    broken: {
      integrated_alerts: null,
      errors: { integrated_alerts: "Integrated alerts data is unavailable" },
    },
  },
};

describe("toAlertsSummary", () => {
  it("settles the wire into the period, the assessed count and the areas with alerts", () => {
    expect(toAlertsSummary(wire)).toEqual({
      startDate: "2026-10-05",
      endDate: "2026-10-11",
      assessedCount: 2,
      newAlertAreaHa: { parana: 1457.83 },
    });
  });

  it("reports nothing assessed for an empty response", () => {
    const summary = toAlertsSummary({ ...wire, dashboards: {} });
    expect(summary.assessedCount).toBe(0);
    expect(summary.newAlertAreaHa).toEqual({});
  });

  it("reports nothing assessed when every total failed", () => {
    const summary = toAlertsSummary({
      ...wire,
      dashboards: {
        a: { integrated_alerts: null, errors: { integrated_alerts: "down" } },
        b: { integrated_alerts: null, errors: { integrated_alerts: "down" } },
      },
    });
    expect(summary.assessedCount).toBe(0);
    expect(summary.newAlertAreaHa).toEqual({});
  });
});

describe("new alerts", () => {
  const summary = toAlertsSummary(wire);

  it("flags only the dashboards whose period carried alerts", () => {
    expect(hasNewAlerts(summary, "parana")).toBe(true);
    expect(hasNewAlerts(summary, "quiet")).toBe(false);
    expect(hasNewAlerts(summary, "broken")).toBe(false);
    expect(hasNewAlerts(summary, "not-assessed")).toBe(false);
  });

  it("counts across the ids on the page, unassessed ones included", () => {
    expect(
      countWithNewAlerts(summary, ["parana", "quiet", "broken", "other"])
    ).toBe(1);
  });
});

describe("formatPeriodRange", () => {
  it("collapses a period inside one month", () => {
    expect(formatPeriodRange("2026-10-05", "2026-10-11", "en")).toBe(
      "Oct 5–11"
    );
  });

  it("names both months when the period crosses one", () => {
    expect(formatPeriodRange("2026-10-26", "2026-11-01", "en")).toBe(
      "Oct 26 – Nov 1"
    );
  });

  it("names both years when the period crosses a year end", () => {
    expect(formatPeriodRange("2025-12-28", "2026-01-03", "en")).toBe(
      "Dec 28, 2025 – Jan 3, 2026"
    );
  });
});

describe("formatAlertArea", () => {
  it("rounds to whole hectares with thousands separators from 10 ha", () => {
    expect(formatAlertArea(1457.83, "en")).toBe("1,458 ha");
    expect(formatAlertArea(21973.87, "en")).toBe("21,974 ha");
    expect(formatAlertArea(12, "en")).toBe("12 ha");
  });

  it("keeps a decimal for small weeks, and never prints 0 ha", () => {
    expect(formatAlertArea(3.13, "en")).toBe("3.1 ha");
    expect(formatAlertArea(0.52, "en")).toBe("0.5 ha");
    expect(formatAlertArea(0.01, "en")).toBe("<0.1 ha");
  });
});

describe("in another language", () => {
  // Intl spaces some forms with non-breaking spaces.
  const plain = (text: string | undefined) => text?.replace(/\s/g, " ");

  it("dates the period in the locale's own order and month names", () => {
    expect(plain(formatPeriodRange("2026-10-05", "2026-10-11", "es"))).toBe(
      "5–11 oct"
    );
    expect(plain(formatPeriodRange("2026-10-26", "2026-11-01", "fr"))).toBe(
      "26 oct. – 1 nov."
    );
  });

  it("writes the area with the locale's separators", () => {
    expect(plain(formatAlertArea(1457.83, "pt"))).toBe("1.458 ha");
    expect(plain(formatAlertArea(3.13, "fr"))).toBe("3,1 ha");
    expect(plain(formatAlertArea(0.01, "es"))).toBe("<0,1 ha");
  });

  it("phrases the data dates in the locale", () => {
    const both = { latestAlertDate: "2026-11-13", updatedOn: "2026-11-15" };
    expect(plain(read(formatFreshness(both, "es"), "es"))).toBe(
      "Datos actualizados el 15 nov · alertas hasta el 13 nov 2026"
    );
  });
});

describe("toAlertsFreshness", () => {
  // Through the schema, since it owns the alert_date check.
  const latest = (alert_date: string, version: string) =>
    toAlertsFreshness(
      IntegratedAlertsLatestResponseSchema.parse({
        data: { alert_date, version },
      })
    );

  it("reads the detection date and the release date from its version", () => {
    // The analytics API's response on 2026-10-22.
    expect(latest("2026-10-16", "v20261018")).toEqual({
      latestAlertDate: "2026-10-16",
      updatedOn: "2026-10-18",
    });
  });

  it.each([["20261018"], ["v2026-10-18"], ["v20261018.1"], ["v20260230"]])(
    "throws on a version that is not a release date: %s",
    (version) => {
      expect(() => latest("2026-10-16", version)).toThrow(
        `Unexpected integrated alerts version: ${version}`
      );
    }
  );

  it.each([["20261016"], ["2026-10-16T00:00:00"], ["2026-02-30"]])(
    "rejects an alert date that is not a calendar date: %s",
    (alertDate) => {
      expect(() => latest(alertDate, "v20261018")).toThrow();
    }
  );
});

describe("awaitingPeriodData", () => {
  it.each([
    ["2026-10-16", true],
    ["2026-10-17", true],
    ["2026-10-18", false],
    ["2026-10-20", false],
  ])(
    "period from 2026-10-18, detections up to %s: %s",
    (latestAlertDate, expected) => {
      expect(
        awaitingPeriodData("2026-10-18", {
          latestAlertDate,
          updatedOn: "2026-10-21",
        })
      ).toBe(expected);
    }
  );
});

describe("formatFreshness", () => {
  const both = { latestAlertDate: "2026-11-13", updatedOn: "2026-11-15" };
  const acrossYears = {
    latestAlertDate: "2026-12-31",
    updatedOn: "2027-01-02",
  };

  it("puts the release first and the year once, at the end", () => {
    expect(read(formatFreshness(both, "en"))).toBe(
      "Data updated Nov 15 · alerts to Nov 13, 2026"
    );
    expect(read(formatFreshness(both, "en", "day-first"))).toBe(
      "Data updated 15 Nov · alerts to 13 Nov 2026"
    );
  });

  it("gives both dates their year when they fall in different ones", () => {
    expect(read(formatFreshness(acrossYears, "en"))).toBe(
      "Data updated Jan 2, 2027 · alerts to Dec 31, 2026"
    );
    expect(read(formatFreshness(acrossYears, "en", "day-first"))).toBe(
      "Data updated 2 Jan 2027 · alerts to 31 Dec 2026"
    );
  });

  it("prints the one date it has", () => {
    expect(read(formatFreshness({ latestAlertDate: "2026-11-13" }, "en"))).toBe(
      "Alerts to Nov 13, 2026"
    );
    expect(
      read(formatFreshness({ updatedOn: "2026-11-15" }, "en", "day-first"))
    ).toBe("Data updated 15 Nov 2026");
  });

  it("prints nothing without either date", () => {
    expect(read(formatFreshness({}, "en"))).toBeUndefined();
  });
});

describe("formatDataUpdated", () => {
  it("dates the release without a year, like the period before it", () => {
    expect(read(formatDataUpdated("2026-11-15", "en", "2026-11-13"))).toBe(
      "Data updated Nov 15"
    );
  });

  it("gives the release its year when it falls after the period's year", () => {
    expect(read(formatDataUpdated("2027-01-02", "en", "2026-12-31"))).toBe(
      "Data updated Jan 2, 2027"
    );
  });
});

describe("alertsStripAction", () => {
  it("links to the alerts list when the dashboard has one, whatever the offer", () => {
    expect(
      alertsStripAction({ alertsWidgetId: "w-alerts", offer: undefined })
    ).toEqual({ kind: "view", widgetId: "w-alerts" });
    expect(
      alertsStripAction({ alertsWidgetId: "w-new", offer: "building" })
    ).toEqual({ kind: "view", widgetId: "w-new" });
  });

  it("offers the add button in the state it is given", () => {
    for (const state of ["idle", "building", "disabled"] as const) {
      expect(
        alertsStripAction({ alertsWidgetId: undefined, offer: state })
      ).toEqual({ kind: "add", state });
    }
  });

  it("offers nothing without an offer", () => {
    expect(
      alertsStripAction({ alertsWidgetId: undefined, offer: undefined })
    ).toEqual({ kind: "none" });
  });
});

describe("with fires", () => {
  const integrated = toAlertsSummary({
    start_date: "2026-11-07",
    end_date: "2026-11-13",
    dashboards: {
      both: { integrated_alerts: 12, errors: {} },
      integrated: { integrated_alerts: 5, errors: {} },
      quiet: { integrated_alerts: null, errors: {} },
    },
  });
  const fires = {
    start_date: "2026-11-09",
    end_date: "2026-11-15",
    dashboards: {
      both: { fire_alerts: 3, errors: {} },
      fires: { fire_alerts: 4, errors: {} },
      quiet: { fire_alerts: 0, errors: {} },
      failed: { fire_alerts: null, errors: {} },
    },
  };
  const summary = withFireAlerts(integrated, fires)!;

  it("leaves the integrated summary alone without fires, and is nothing without either", () => {
    expect(withFireAlerts(integrated, undefined)).toBe(integrated);
    expect(withFireAlerts(undefined, undefined)).toBeUndefined();
    expect(
      withFireAlerts(undefined, {
        start_date: null,
        end_date: null,
        dashboards: {},
      })
    ).toBeUndefined();
  });

  it("gives no all clear from fires alone", () => {
    const quiet = {
      ...fires,
      dashboards: { quiet: { fire_alerts: 0, errors: {} } },
    };
    // Every area failed, in a request that did not.
    const failed = toAlertsSummary({
      start_date: "2026-11-07",
      end_date: "2026-11-13",
      dashboards: { quiet: { integrated_alerts: null, errors: {} } },
    });

    expect(withFireAlerts(undefined, quiet)).toBeUndefined();
    expect(withFireAlerts(failed, quiet)).toBe(failed);
  });

  it("reports fires on their own, over their period, without integrated alerts", () => {
    expect(withFireAlerts(undefined, fires)).toEqual({
      startDate: "2026-11-09",
      endDate: "2026-11-15",
      assessedCount: 3,
      newAlertAreaHa: {},
      newFireCounts: { both: 3, fires: 4 },
      firesPeriod: { startDate: "2026-11-09", endDate: "2026-11-15" },
    });
  });

  it("keeps the fire counts, their period and counts either source as assessed", () => {
    expect(summary.newFireCounts).toEqual({ both: 3, fires: 4 });
    expect(summary.firesPeriod).toEqual({
      startDate: "2026-11-09",
      endDate: "2026-11-15",
    });
    expect(summary.assessedCount).toBe(5);
  });

  it("flags a dashboard with news from either source, once", () => {
    const ids = ["both", "fires", "integrated", "quiet", "failed"];
    expect(countWithNewAlerts(summary, ids)).toBe(3);
    expect(ids.map((id) => newAlertSources(summary, id))).toEqual([
      2, 1, 1, 0, 0,
    ]);
  });

  it("spans both periods", () => {
    expect(overallPeriod(summary)).toEqual({
      startDate: "2026-11-07",
      endDate: "2026-11-15",
    });
  });
});
