// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AlertsFreshness, AlertsSummary } from "../../lib/alerts-summary";
import DashboardsAlertsOverview from "../DashboardsAlertsOverview";

const summary: AlertsSummary = {
  startDate: "2026-10-05",
  endDate: "2026-10-11",
  assessedCount: 3,
  newAlertAreaHa: { a: 1457.83, c: 9 },
};

const freshness: AlertsFreshness = {
  latestAlertDate: "2026-10-09",
  updatedOn: "2026-10-11",
};

const renderOverview = (
  props: Partial<Parameters<typeof DashboardsAlertsOverview>[0]> = {}
) =>
  render(
    <ChakraProvider value={defaultSystem}>
      <DashboardsAlertsOverview
        summary={summary}
        dashboardIds={["a", "b", "c", "d"]}
        freshness={freshness}
        loading={false}
        {...props}
      />
    </ChakraProvider>
  );

describe("DashboardsAlertsOverview", () => {
  it("counts the dashboards with new alerts against all on the page", () => {
    renderOverview();

    expect(
      screen.getByText("2 of 4 dashboards have new alerts detected Oct 5–11")
    ).toBeTruthy();
    expect(
      screen.getByText("Data updated Oct 11 · alerts to Oct 9, 2026")
    ).toBeTruthy();
  });

  it("uses the singular for a single dashboard", () => {
    renderOverview({ dashboardIds: ["a"] });

    expect(
      screen.getByText("1 of 1 dashboard has new alerts detected Oct 5–11")
    ).toBeTruthy();
  });

  it("shows the count without dates when they failed", () => {
    renderOverview({ freshness: undefined });

    expect(
      screen.getByText("2 of 4 dashboards have new alerts detected Oct 5–11")
    ).toBeTruthy();
    expect(screen.queryByText(/Data updated/)).toBeNull();
  });

  it("says none were detected yet when the period starts after the latest detection", () => {
    renderOverview({
      summary: { ...summary, newAlertAreaHa: {} },
      freshness: { latestAlertDate: "2026-10-04", updatedOn: "2026-10-06" },
    });

    expect(screen.getByText("No alerts detected Oct 5–11 yet")).toBeTruthy();
    expect(screen.queryByText(/dashboards have new alerts/)).toBeNull();
    expect(
      screen.getByText("Data updated Oct 6 · alerts to Oct 4, 2026")
    ).toBeTruthy();
  });

  it("shimmers while the summary or the dates load", () => {
    const { container } = renderOverview({
      summary: undefined,
      freshness: undefined,
      loading: true,
    });

    expect(container.textContent).toBe("");
    expect(container.querySelectorAll(".chakra-skeleton")).toHaveLength(2);
  });

  it("holds its height, silently, when the summary failed", () => {
    const { container } = renderOverview({ summary: undefined });

    expect(container.textContent).toBe("");
    expect(container.firstElementChild).not.toBeNull();
  });

  it("stays silent when no dashboard could be assessed", () => {
    const { container } = renderOverview({
      summary: { ...summary, assessedCount: 0, newAlertAreaHa: {} },
    });

    expect(container.textContent).toBe("");
    expect(container.firstElementChild).not.toBeNull();
  });
});

describe("DashboardsAlertsOverview with fires", () => {
  const withFires: AlertsSummary = {
    ...summary,
    newFireCounts: { a: 2, b: 7 },
    firesPeriod: { startDate: "2026-10-07", endDate: "2026-10-13" },
  };
  const firesFreshness = {
    latestAlertDate: "2026-10-13",
    updatedOn: "2026-10-14",
  };

  it("counts either source once, with no dates, and dates each source", () => {
    renderOverview({ summary: withFires, withFires: true, firesFreshness });

    expect(
      screen.getByText("3 of 4 dashboards have new alerts this week")
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Integrated alerts updated Oct 11, to Oct 9 · Fires updated Oct 14, to Oct 13, 2026"
      )
    ).toBeTruthy();
  });

  it("keeps saying none were detected yet when Integrated data is behind the period", () => {
    renderOverview({
      summary: { ...withFires, newAlertAreaHa: {}, newFireCounts: {} },
      withFires: true,
      freshness: { latestAlertDate: "2026-10-04", updatedOn: "2026-10-06" },
      firesFreshness,
    });

    expect(screen.getByText("No alerts detected this week yet")).toBeTruthy();
    expect(screen.queryByText(/dashboards have new alerts/)).toBeNull();
  });

  const openTooltip = () =>
    fireEvent.pointerMove(
      screen.getByRole("img", { name: "About the alerts data" }),
      { pointerType: "mouse" }
    );

  it("gives each source's exact week in the tooltip", async () => {
    renderOverview({ summary: withFires, withFires: true, firesFreshness });
    openTooltip();

    expect(
      await screen.findByText("Integrated alerts counted: Oct 5–11")
    ).toBeTruthy();
    expect(screen.getByText("Fire alerts counted: Oct 7–13")).toBeTruthy();
  });

  it("dates no Integrated week while only fires are summarised", async () => {
    renderOverview({
      summary: { ...withFires, firesOnly: true },
      withFires: true,
      firesFreshness,
    });
    openTooltip();

    expect(
      await screen.findByText("Fire alerts counted: Oct 7–13")
    ).toBeTruthy();
    expect(screen.queryByText(/Integrated alerts counted/)).toBeNull();
  });

  it("leaves out a source whose dates failed", () => {
    renderOverview({ summary: withFires, withFires: true });

    expect(
      screen.getByText("Integrated alerts updated Oct 11, to Oct 9, 2026")
    ).toBeTruthy();
  });

  it("keeps each year when the two sources' dates fall in different years", () => {
    renderOverview({
      summary: withFires,
      withFires: true,
      freshness: { latestAlertDate: "2026-12-26", updatedOn: "2026-12-28" },
      firesFreshness: {
        latestAlertDate: "2027-01-02",
        updatedOn: "2027-01-03",
      },
    });

    expect(
      screen.getByText(
        "Integrated alerts updated Dec 28, to Dec 26, 2026 · Fires updated Jan 3, to Jan 2, 2027"
      )
    ).toBeTruthy();
  });
});
