// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  FireAlertsListResponseSchema,
  toFireAlertsList,
} from "../../api/fire-alerts";
import { FIRE_ALERTS_LIST_WIRE } from "../../api/__tests__/fixtures";
import { rowsInRange } from "../../lib/alertsWidgets";
import {
  fireChipRange,
  type FireAlertsChip,
  type FireAlertsConfidence,
} from "../../lib/fireAlertsWidgets";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { chooseFromMenu } from "./chakraMenu";
import DashboardFireAlertsList from "../DashboardFireAlertsList";

const list = toFireAlertsList(
  FireAlertsListResponseSchema.parse(FIRE_ALERTS_LIST_WIRE)
);

type ListProps = React.ComponentProps<typeof DashboardFireAlertsList>;

/** The container's derivation, so the pane is fed what it would really get. */
function propsFor(
  chip: FireAlertsChip,
  confidence: FireAlertsConfidence = "all",
  custom?: DateRange
): ListProps {
  const range = fireChipRange(chip, list.latestAlertDate, custom);
  return {
    view: { kind: "ready", range, latestAlertDate: list.latestAlertDate },
    isFetching: false,
    rows: rowsInRange(list.rows, range),
    dataset: { id: 13, name: "VIIRS fire alerts" },
    chip,
    confidence,
    custom,
    mapPane: <div data-testid="map-pane" />,
    sideBySide: true,
    onChip: vi.fn<ListProps["onChip"]>(),
    onConfidence: vi.fn<ListProps["onConfidence"]>(),
    onCustomChange: vi.fn<ListProps["onCustomChange"]>(),
    onDownloadCsv: vi.fn<ListProps["onDownloadCsv"]>(),
    onRetry: vi.fn<ListProps["onRetry"]>(),
  };
}

const renderList = (props: Partial<ListProps> = {}) => {
  const merged: ListProps = { ...propsFor("last-2-weeks"), ...props };
  render(
    <ChakraProvider value={defaultSystem}>
      <DashboardFireAlertsList {...merged} />
    </ChakraProvider>
  );
  return merged;
};

const table = () => screen.getByRole("table", { name: "Fire alert days" });

const rowsOf = () => within(table()).getAllByRole("row");

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

const headersOf = () =>
  within(table())
    .getAllByRole("columnheader")
    .map((header) => header.textContent);

const kpi = (name: string) => screen.getByRole("group", { name }).textContent;

const descriptionOf = (item: HTMLElement) =>
  document.getElementById(item.getAttribute("aria-describedby") ?? "")
    ?.textContent;

describe("DashboardFireAlertsList", () => {
  it("captions the list with its source dataset", () => {
    renderList();
    expect(screen.getByText("VIIRS fire alerts")).toBeTruthy();
  });

  it("heads the list with the detections and the days that had any, in the period on show", () => {
    renderList();
    expect(kpi("Detections")).toBe("90detections30 NOV – 13 DEC 2026");
    expect(kpi("Days with detections")).toBe("9days with detectionsOF 14 DAYS");
  });

  it("lists every day of the period, a day without detections at 0, with each level and the total", () => {
    renderList();
    // The unit is in every count header for screen readers, off screen.
    expect(headersOf()).toEqual([
      "Date",
      "Low detections",
      "Nominal detections",
      "High detections",
      "Total detections",
    ]);
    const rows = rowsOf();
    expect(rows).toHaveLength(1 + 10);
    expect(cellsOf(rows[1])).toEqual(["13 Dec 2026", "3", "10", "2", "15"]);
    expect(cellsOf(rows[2])).toEqual(["12 Dec 2026", "0", "0", "0", "0"]);
  });

  it("shows only the high confidence detections under High, the quiet days still listed", () => {
    renderList(propsFor("last-week", "high"));
    expect(headersOf()).toEqual(["Date", "High detections"]);
    expect(rowsOf().slice(1).map(cellsOf)).toEqual([
      ["13 Dec 2026", "2"],
      ["12 Dec 2026", "0"],
      ["11 Dec 2026", "0"],
      ["10 Dec 2026", "1"],
      ["9 Dec 2026", "0"],
      ["8 Dec 2026", "6"],
      ["7 Dec 2026", "0"],
    ]);
    expect(kpi("Detections")).toContain("9detections");
    expect(kpi("Days with detections")).toContain("3days with detections");
    expect(
      screen.getByText("3 days with detections · 9 detections in this period")
    ).toBeTruthy();
  });

  it("offers Last week, Last 2 weeks and Custom in that order, and reports chip choices up", () => {
    const props = renderList();
    const chips = within(screen.getByRole("group", { name: "List period" }))
      .getAllByRole("button")
      .map((chip) => [chip.textContent, chip.getAttribute("aria-pressed")]);
    expect(chips).toEqual([
      ["Last week", "false"],
      ["Last 2 weeks", "true"],
      ["Custom", "false"],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Last week" }));
    expect(props.onChip).toHaveBeenCalledWith("last-week");
    // The rows are the container's; this pane did not change them.
    expect(rowsOf()).toHaveLength(1 + 10);
  });

  it("offers All and High in the Confidence dropdown, and no land filter", async () => {
    const props = renderList();
    expect(screen.queryByRole("button", { name: /Intersects/ })).toBeNull();
    await chooseFromMenu(
      screen.getByRole("button", { name: "Confidence: All" }),
      "High"
    );
    expect(props.onConfidence).toHaveBeenCalledWith("high");
    expect(screen.queryByRole("menuitem", { name: "Highest" })).toBeNull();
  });

  it("offers the daily totals on show as a CSV download, and no alert locations", async () => {
    const props = renderList();
    await chooseFromMenu(
      screen.getByRole("button", { name: "Download" }),
      "Daily totals (CSV)"
    );
    expect(props.onDownloadCsv).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    const totals = await screen.findByRole("menuitem", {
      name: "Daily totals (CSV)",
    });
    expect(descriptionOf(totals)).toBe("The 14 days on show.");
    // The fire data has no points endpoint: no other file, not even disabled.
    expect(screen.getAllByRole("menuitem")).toEqual([totals]);
    expect(screen.queryByRole("group", { name: "Prepared on request" })).toBe(
      null
    );
  });

  it("opens the custom dates bounded to the data the backend keeps, and reports a changed bound", async () => {
    const props = renderList(
      propsFor("custom", "all", { start: "2026-12-07", end: "2026-12-13" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    expect(props.onChip).toHaveBeenCalledWith("custom");

    const start = await screen.findByLabelText("Custom period start");
    // 364 days back from the last complete day, and no later than the end.
    expect(start.getAttribute("min")).toBe("2025-12-15");
    expect(start.getAttribute("max")).toBe("2026-12-13");
    expect(screen.getByLabelText("Custom period end").getAttribute("max")).toBe(
      "2026-12-13"
    );

    fireEvent.change(start, { target: { value: "2026-06-01" } });
    expect(props.onCustomChange).toHaveBeenCalledWith({
      start: "2026-06-01",
      end: "2026-12-13",
    });
  });

  it("says what a detection is under the period on show", () => {
    renderList();
    expect(
      screen.getByText(
        "Fire alert detections per day from 30 Nov 2026 to 13 Dec 2026, newest first. Each detection is a heat anomaly seen by the VIIRS satellite sensor, not burned area. Low confidence detections can be false."
      )
    ).toBeTruthy();
  });

  it("pages at ten days, with the figures of the whole period", () => {
    renderList();
    expect(
      screen.getByText(
        "Showing 1–10 of 14 days · 9 days with detections · 90 detections in this period"
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(rowsOf()).toHaveLength(1 + 4);
    expect(cellsOf(rowsOf()[4])[0]).toBe("30 Nov 2026");
  });

  it("holds the chips until the first list arrives, with a loading state", () => {
    renderList({ view: { kind: "loading" }, rows: [] });
    expect(screen.getByLabelText("Loading alerts")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Last week" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Custom" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("shows the backend's sentence with a Retry only when it is worth one", () => {
    const sentence =
      "Fire alerts data is unavailable right now. Please try again in a moment.";
    const props = renderList({
      view: {
        kind: "error",
        failure: { kind: "unavailable", detail: sentence },
      },
      rows: [],
    });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(sentence);
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("offers no Retry for an area the backend refuses", () => {
    renderList({
      view: {
        kind: "error",
        failure: { kind: "rejected", detail: "Not available here." },
      },
      rows: [],
    });
    expect(
      within(screen.getByRole("alert")).queryByRole("button", { name: "Retry" })
    ).toBeNull();
  });

  it("dims the rows on show while a wider window loads", () => {
    renderList({ isFetching: true });
    expect(table().closest("[aria-busy='true']")).toBeTruthy();
  });
});
