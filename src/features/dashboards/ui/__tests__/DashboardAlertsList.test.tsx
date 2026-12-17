// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { toAlertsList } from "../../api/alerts";
import { ALERTS_LIST_WIRE } from "../../api/__tests__/fixtures";
import {
  alertsHeadline,
  chipRange,
  rowsInRange,
  visibleRows,
  type AlertsChip,
  type AlertsConfidence,
  sinceRange,
} from "../../lib/alertsWidgets";
import { DATASET_CARD_BY_ID } from "@/app/constants/datasets";
import { INTEGRATED_ALERTS_DATASET_ID } from "../../lib/widgets";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { chooseFromMenu } from "./chakraMenu";
import DashboardAlertsList from "../DashboardAlertsList";
import type { AlertsListView } from "../AlertsListFrame";
import type { AlertsFailure } from "../alertsListParts";

const list = toAlertsList(ALERTS_LIST_WIRE);

type ListProps = React.ComponentProps<typeof DashboardAlertsList>;

/** The container's `ready` view for a period, as it would really derive it. */
function readyView(range: DateRange, failure?: AlertsFailure): AlertsListView {
  return {
    kind: "ready",
    range,
    bounds: sinceRange(list.anchor),
    failure,
  };
}

/** The container's derivation, so the pane is fed what it would really get. */
function propsFor(
  chip: AlertsChip,
  confidence: AlertsConfidence = "all",
  custom?: DateRange
): ListProps {
  const range = chipRange(chip, list, custom);
  return {
    view: readyView(range),
    isFetching: false,
    rows: visibleRows(rowsInRange(list.rows, range), confidence),
    headline: alertsHeadline(list, confidence),
    dataset: { id: 13, name: "Integrated alerts" },
    chip,
    confidence,
    landFilter: "any",
    custom,
    mapPane: <div data-testid="map-pane" />,
    sideBySide: true,
    onChip: vi.fn<ListProps["onChip"]>(),
    onConfidence: vi.fn<ListProps["onConfidence"]>(),
    onLandFilter: vi.fn<ListProps["onLandFilter"]>(),
    onCustomChange: vi.fn<ListProps["onCustomChange"]>(),
    onDownloadCsv: vi.fn<ListProps["onDownloadCsv"]>(),
    onDownloadLocations: vi.fn<NonNullable<ListProps["onDownloadLocations"]>>(),
    onRetry: vi.fn<ListProps["onRetry"]>(),
  };
}

const renderList = (props: Partial<ListProps> = {}) => {
  const merged: ListProps = { ...propsFor("new-week"), ...props };
  render(
    <ChakraProvider value={defaultSystem}>
      <DashboardAlertsList {...merged} />
    </ChakraProvider>
  );
  return merged;
};

const rowsOf = () =>
  within(screen.getByRole("table", { name: "Alert days" })).getAllByRole("row");

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

const UNAVAILABLE =
  "Integrated alerts data is unavailable right now. Please try again in a moment.";

const dropdown = (name: string) => screen.getByRole("button", { name });

const kpi = (name: string) => screen.getByRole("group", { name }).textContent;

/** The line a menu item points at with `aria-describedby`. */
const descriptionOf = (item: HTMLElement) =>
  document.getElementById(item.getAttribute("aria-describedby") ?? "")
    ?.textContent;

describe("DashboardAlertsList", () => {
  it("captions the list with its source dataset (PZB-1738)", () => {
    renderList();

    const name = DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name;
    expect(name).toBe("Integrated alerts");
    expect(screen.getByText(/^SOURCE:/).textContent).toBe(
      `SOURCE: ${name} · Learn more`
    );
  });

  it("shows the headline figures, the new week's days with NEW badges, and totals in the footer", () => {
    renderList();

    // The new week's hectares with the days it covers, and the 30 days to
    // the latest alert date.
    expect(kpi("New alerts")).toBe(
      "35.7ha of new alertsDETECTED 10 – 16 OCT 2026"
    );
    expect(kpi("Alerts since")).toBe(
      "105.7ha of alerts since 17 Sep17 SEP – 16 OCT 2026"
    );
    // The data dates sit in the card's params row, not in here.
    expect(screen.queryByText(/DATA UPDATED|ALERTS TO/)).toBeNull();
    const newPill = screen.getByRole("button", { name: "New alerts" });
    expect(newPill.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByText(
        /Alert days from 10 Oct 2026 to 16 Oct 2026, newest first/
      )
    ).toBeTruthy();

    // The Stage 1 columns: badge, date, the tiers the day had, its area.
    const table = screen.getByRole("table", { name: "Alert days" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent)
    ).toEqual(["", "Alert date", "Confidence", "Total area (ha)"]);
    const rows = rowsOf();
    expect(rows).toHaveLength(1 + 5);
    expect(cellsOf(rows[1])).toEqual([
      "NEW",
      "16 Oct 2026",
      "High · Highest",
      "5",
    ]);
    expect(cellsOf(rows[5])).toEqual([
      "NEW",
      "10 Oct 2026",
      "High · Highest",
      "15.5",
    ]);
    expect(screen.getAllByText("NEW")).toHaveLength(5);

    expect(
      screen.getByText("5 alert days · 35.7 ha in this period")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();
    // The map pane the container passes in sits in the same card.
    expect(screen.getByTestId("map-pane")).toBeTruthy();
  });

  it("gives the headline figures in the shown tier", () => {
    renderList(propsFor("new-week", "highest"));
    expect(kpi("New alerts")).toContain("7.6ha of new alerts");
    expect(kpi("Alerts since")).toContain("20.7ha of alerts since 17 Sep");
  });

  it("names only the tiers a day had alerts in", () => {
    renderList();
    const rows = rowsOf();
    // 15 Oct had no highest-confidence area, 14 Oct no high.
    expect(cellsOf(rows[2])).toEqual(["NEW", "15 Oct 2026", "High", "2.1"]);
    expect(cellsOf(rows[3])).toEqual(["NEW", "14 Oct 2026", "Highest", "1.6"]);
  });

  it("offers New alerts, Last 30 days and Custom, and reports chip choices up without filtering itself", () => {
    const props = renderList();
    expect(
      screen
        .getAllByRole("button", { pressed: false })
        .concat(screen.getAllByRole("button", { pressed: true }))
        .map((pill) => pill.textContent)
        .sort()
    ).toEqual(["Custom", "Last 30 days", "New alerts"]);
    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    expect(props.onChip).toHaveBeenCalledWith("last-30-days");
    // The rows are the container's; this pane did not change them.
    expect(rowsOf()).toHaveLength(1 + 5);
  });

  it("offers the confidence tiers in a dropdown and reports the choice", async () => {
    const props = renderList();
    await chooseFromMenu(dropdown("Confidence: All"), "Highest");
    expect(props.onConfidence).toHaveBeenCalledWith("highest");
  });

  it("offers the land filters in a dropdown and reports the choice", async () => {
    const props = renderList();
    await chooseFromMenu(dropdown("Intersects: Any"), "Natural lands");
    expect(props.onLandFilter).toHaveBeenCalledWith("natural_lands");

    await chooseFromMenu(dropdown("Intersects: Any"), "Any");
    expect(props.onLandFilter).toHaveBeenLastCalledWith("any");
  });

  it("shows a single tier in the cells, dropping the days with none, and names the land filter", () => {
    renderList({
      ...propsFor("new-week", "highest"),
      landFilter: "natural_lands",
    });
    expect(
      screen.getByRole("button", { name: "Confidence: Highest" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Intersects: Natural lands" })
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Alert days from 10 Oct 2026 to 16 Oct 2026, on natural lands, newest first/
      )
    ).toBeTruthy();
    // 10–16 Oct has five days; the 15th had no highest-confidence area.
    const rows = rowsOf().slice(1);
    expect(rows.map((row) => cellsOf(row)[1])).toEqual([
      "16 Oct 2026",
      "14 Oct 2026",
      "12 Oct 2026",
      "10 Oct 2026",
    ]);
    expect(rows.map((row) => cellsOf(row)[2])).toEqual([
      "Highest",
      "Highest",
      "Highest",
      "Highest",
    ]);
    expect(cellsOf(rows[0])[3]).toBe("0.8");
    expect(
      screen.getByText("4 alert days · 7.6 ha in this period")
    ).toBeTruthy();
  });

  it("pages at ten rows with numbered pages", () => {
    renderList(propsFor("last-30-days"));
    expect(rowsOf()).toHaveLength(1 + 10);
    expect(
      screen.getByText(
        "Showing 1–10 of 14 alert days · 105.7 ha in this period"
      )
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Page 1" })
        .getAttribute("aria-current")
    ).toBe("page");

    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(rowsOf()).toHaveLength(1 + 4);
    expect(
      screen.getByText(
        "Showing 11–14 of 14 alert days · 105.7 ha in this period"
      )
    ).toBeTruthy();
    expect(cellsOf(rowsOf()[4])[1]).toBe("18 Sep 2026");

    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(rowsOf()).toHaveLength(1 + 10);
  });

  // Each choice that changes the rows a page indexes starts them over at
  // page 1, even when the rows it receives happen to be the same ones.
  it.each<[string, (props: ListProps) => ListProps]>([
    ["the land filter", (props) => ({ ...props, landFilter: "natural_lands" })],
    [
      "the chip",
      (props) => ({
        ...props,
        chip: "custom",
        custom: props.view.kind === "ready" ? props.view.range : undefined,
      }),
    ],
    ["the tier", (props) => ({ ...props, confidence: "high" })],
  ])("goes back to page 1 when %s changes", (_choice, change) => {
    const props = propsFor("last-30-days");
    const { rerender } = render(
      <ChakraProvider value={defaultSystem}>
        <DashboardAlertsList {...props} />
      </ChakraProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(
      screen
        .getByRole("button", { name: "Page 2" })
        .getAttribute("aria-current")
    ).toBe("page");

    rerender(
      <ChakraProvider value={defaultSystem}>
        <DashboardAlertsList {...change(props)} />
      </ChakraProvider>
    );
    expect(
      screen
        .getByRole("button", { name: "Page 1" })
        .getAttribute("aria-current")
    ).toBe("page");
    expect(cellsOf(rowsOf()[1])[1]).toBe("16 Oct 2026");
  });

  it("opens the Start and End dates from the Custom pill, bounded to the 30 days and to each other, and reports a changed bound", async () => {
    const props = renderList(
      propsFor("custom", "all", { start: "2026-10-10", end: "2026-10-16" })
    );
    expect(screen.queryByLabelText("Custom period start")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    expect(props.onChip).toHaveBeenCalledWith("custom");

    const start = await screen.findByLabelText("Custom period start");
    const end = screen.getByLabelText("Custom period end");
    expect(screen.getByText("Start")).toBeTruthy();
    expect(screen.getByText("End")).toBeTruthy();
    expect(start.getAttribute("value")).toBe("2026-10-10");
    // 30 days back from the latest alert date, and no later than the end.
    expect(start.getAttribute("min")).toBe("2026-09-17");
    expect(start.getAttribute("max")).toBe("2026-10-16");
    // No earlier than the start, and no later than the latest alert date.
    expect(end.getAttribute("min")).toBe("2026-10-10");
    expect(end.getAttribute("max")).toBe("2026-10-16");

    fireEvent.change(start, { target: { value: "2026-10-05" } });
    expect(props.onCustomChange).toHaveBeenCalledWith({
      start: "2026-10-05",
      end: "2026-10-16",
    });
  });

  it("refuses an end before the start, saying so, and ignores a bound outside the 30 days", async () => {
    const props = renderList(
      propsFor("custom", "all", { start: "2026-10-10", end: "2026-10-16" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    const start = await screen.findByLabelText("Custom period start");
    const end = screen.getByLabelText("Custom period end");

    fireEvent.change(end, { target: { value: "2026-10-08" } });
    expect(props.onCustomChange).not.toHaveBeenCalled();
    expect(screen.getByText("End must be on or after start.")).toBeTruthy();

    fireEvent.change(end, { target: { value: "2026-10-12" } });
    expect(props.onCustomChange).toHaveBeenLastCalledWith({
      start: "2026-10-10",
      end: "2026-10-12",
    });
    expect(screen.queryByText("End must be on or after start.")).toBeNull();

    // A year still being typed, and a start past the 30 days: ignored
    // without comment.
    fireEvent.change(start, { target: { value: "0002-10-05" } });
    fireEvent.change(start, { target: { value: "2026-09-16" } });
    expect(props.onCustomChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("End must be on or after start.")).toBeNull();
  });

  it("says when the period has no alerts", () => {
    renderList({ rows: [] });
    expect(screen.getByText("No alerts detected in this period.")).toBeTruthy();
    expect(screen.getByText("0 alert days · 0 ha in this period")).toBeTruthy();
  });

  it("shows a loading state before the first response", () => {
    renderList({ view: { kind: "loading" }, rows: [], headline: undefined });
    expect(screen.getByLabelText("Loading alerts")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "New alerts" })).toBeNull();
    for (const name of ["New alerts", "Last 30 days", "Custom"]) {
      expect(
        screen.getByRole("button", { name }).hasAttribute("disabled")
      ).toBe(true);
    }
    expect(screen.queryByText(/in this period/)).toBeNull();
  });

  it("shows the failure with a Retry only when it is worth one", () => {
    const retryable = renderList({
      view: {
        kind: "error",
        failure: { kind: "unavailable", detail: UNAVAILABLE },
      },
      rows: [],
      headline: undefined,
    });
    expect(screen.getByRole("alert").textContent).toContain(UNAVAILABLE);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retryable.onRetry).toHaveBeenCalledTimes(1);
  });

  it("offers no Retry for a reason a retry cannot change", () => {
    renderList({
      view: {
        kind: "error",
        failure: { kind: "rejected", detail: "Area type not supported" },
      },
      rows: [],
      headline: undefined,
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "Area type not supported"
    );
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("dims the rows on show while another list loads", () => {
    renderList({ isFetching: true });
    const table = screen.getByRole("table", { name: "Alert days" });
    expect(table.closest("[aria-busy='true']")).toBeTruthy();
  });

  it("offers the rows on show as a CSV download, nothing when there are none", async () => {
    const props = renderList(propsFor("last-30-days"));
    await chooseFromMenu(dropdown("Download"), "Daily totals (CSV)");
    expect(props.onDownloadCsv).toHaveBeenCalledTimes(1);
    expect(props.onDownloadLocations).not.toHaveBeenCalled();

    cleanup();
    renderList({ rows: [] });
    expect(dropdown("Download").hasAttribute("disabled")).toBe(true);
  });

  it.each([
    ["Alert locations (CSV)", "csv"],
    ["Alert locations (shapefile)", "shp"],
  ] as const)("offers the alert locations as %s", async (item, format) => {
    const props = renderList();
    await chooseFromMenu(dropdown("Download"), item);
    expect(props.onDownloadLocations).toHaveBeenCalledTimes(1);
    expect(props.onDownloadLocations).toHaveBeenCalledWith(format);
    expect(props.onDownloadCsv).not.toHaveBeenCalled();
  });

  it("heads the files by how they arrive and says what each holds, with the alert locations estimated", async () => {
    renderList();
    fireEvent.click(dropdown("Download"));

    const instant = await screen.findByRole("group", { name: "Instant" });
    const totals = within(instant).getByRole("menuitem", {
      name: "Daily totals (CSV)",
    });
    expect(descriptionOf(totals)).toBe("The 5 alert days on show.");

    // 35.7 ha on show, at about 81 alert pixels a hectare.
    const onRequest = screen.getByRole("group", {
      name: "Prepared on request",
    });
    const items = within(onRequest).getAllByRole("menuitem");
    expect(items.map(descriptionOf)).toEqual([
      "Lat, lon of each alert pixel. About 2,900 in this period.",
      "A point for each alert pixel, zipped for GIS. About 2,900 in this period.",
    ]);
    // The menu stays free while a file is prepared: a toast follows it.
    expect(dropdown("Download").hasAttribute("disabled")).toBe(false);
  });

  it("says why an area without alert locations can't download them", async () => {
    renderList({ onDownloadLocations: undefined });
    fireEvent.click(dropdown("Download"));
    const group = await screen.findByRole("group", {
      name: "Prepared on request",
    });
    for (const item of within(group).getAllByRole("menuitem")) {
      expect(item.getAttribute("aria-disabled")).toBe("true");
      expect(descriptionOf(item)).toBe("Not available for this area.");
    }
    expect(
      screen
        .getByRole("menuitem", { name: "Daily totals (CSV)" })
        .getAttribute("aria-disabled")
    ).not.toBe("true");
  });

  it("shows a failed fetch above the rows it still holds", () => {
    const props = renderList({
      view: readyView(chipRange("new-week", list), { kind: "unknown" }),
    });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Couldn't load the alerts.");
    expect(rowsOf()).toHaveLength(1 + 5);
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });
});
