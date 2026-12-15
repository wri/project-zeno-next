// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../api/alerts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/alerts")>()),
  fetchAlertsList: vi.fn(),
}));

// The browser save is DOM glue; the test reads what would be saved.
vi.mock("@/src/shared/lib/csv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/shared/lib/csv")>()),
  downloadCsv: vi.fn(),
}));

vi.mock("../../api/alert-locations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/alert-locations")>()),
  prepareAlertLocations: vi.fn(),
}));

// How current the data is comes from the analytics API, not the list.
vi.mock("../../api/analytics", () => ({
  fetchIntegratedAlertsFreshness: vi.fn(),
}));

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn(), update: vi.fn(), dismiss: vi.fn() },
}));

// The map pane's body is MapLibre's; a stub that exposes the layer it was
// given (its period and context) is what this test needs.
vi.mock("../DashboardMapWidget", () => ({
  default: ({
    layer,
  }: {
    layer: {
      tileUrl: string;
      context?: { name: string };
      startDate?: string;
      endDate?: string;
    };
  }) => (
    <div
      data-testid="map-widget"
      data-start={layer.startDate ?? ""}
      data-end={layer.endDate ?? ""}
      data-tiles={layer.tileUrl}
      data-context={layer.context?.name ?? ""}
    />
  ),
}));

import {
  AlertsListError,
  fetchAlertsList,
  toAlertsList,
} from "../../api/alerts";
import {
  ALERTS_LIST_WIRE,
  ALERTS_WIDGET_CONFIG,
} from "../../api/__tests__/fixtures";
import type { DashboardWidget } from "../../api/schemas";
import {
  prepareAlertLocations,
  type AlertLocationsFile,
} from "../../api/alert-locations";
import { fetchIntegratedAlertsFreshness } from "../../api/analytics";
import { toaster } from "@/src/shared/ui/toaster";
import { downloadCsv } from "@/src/shared/lib/csv";
import DashboardAlertsWidget from "../DashboardAlertsWidget";
import { chooseFromMenu } from "./chakraMenu";

const mockedFetch = vi.mocked(fetchAlertsList);
const mockedDownload = vi.mocked(downloadCsv);
const mockedPrepare = vi.mocked(prepareAlertLocations);
const mockedToaster = vi.mocked(toaster);
const mockedFreshness = vi.mocked(fetchIntegratedAlertsFreshness);

/** The abortable preparation the real export runs: an abort rejects it. */
function abortablePrepare() {
  mockedPrepare.mockImplementation(
    (_request, signal) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError"))
        )
      )
  );
}

const widget: DashboardWidget = {
  id: "w-alerts",
  position: 0,
  widget_type: "alerts",
  config: ALERTS_WIDGET_CONFIG,
  created_at: "2026-10-16T00:00:00Z",
  insight: null,
};

const areaAoi = {
  id: "a1",
  position: 0,
  source: "gadm",
  src_id: "BRA.16.137_2",
  subtype: "district-county",
  name: "Guarapuava",
};

const aoi = {
  source: "gadm",
  srcId: "BRA.16.137_2",
  subtype: "district-county",
  name: "Guarapuava",
};

/**
 * A list from a backend that could not read the latest alert date: it
 * counted the window and the calendar week back from today (23 Sep), and
 * the area's latest alert (18 Sep) lags it, so 30 days before that alert
 * (20 Aug) lies outside the window — the one case the widget asks for a
 * wider one.
 */
const LAGGING_WIRE = {
  data_to: "2026-09-18",
  latest_alert_date: null,
  start_date: "2026-08-24",
  end_date: "2026-09-23",
  new_week: { start_date: "2026-09-13", end_date: "2026-09-19" },
  total_area_ha: 3,
  rows: [
    {
      alert_date: "2026-09-18",
      high_ha: 2,
      highest_ha: 1,
      total_ha: 3,
      new: true,
    },
  ],
};
const LAGGING = toAlertsList(LAGGING_WIRE);

/** The lagging list fetched again from 20 Aug: one more day in the extra days. */
const LAGGING_WIDER = toAlertsList({
  ...LAGGING_WIRE,
  start_date: "2026-08-20",
  total_area_ha: 7,
  rows: [
    ...LAGGING_WIRE.rows,
    {
      alert_date: "2026-08-21",
      high_ha: 3,
      highest_ha: 1,
      total_ha: 4,
      new: false,
    },
  ],
});

const NEW_WEEK_FOOTER = "5 alert days · 35.7 ha in this period";
const LAGGING_FOOTER = "1 alert day · 3 ha in this period";

function renderWidget(
  overrides: Partial<React.ComponentProps<typeof DashboardAlertsWidget>> = {},
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <DashboardAlertsWidget
          widget={widget}
          areaAoi={areaAoi}
          isOwner
          isDouble
          onArmDrag={() => {}}
          onToggleSize={() => {}}
          onRename={() => {}}
          onRemove={() => {}}
          {...overrides}
        />
      </ChakraProvider>
    </QueryClientProvider>
  );
}

const mapPane = () => screen.getByTestId("map-widget");

const kpi = (name: string) => screen.getByRole("group", { name }).textContent;

const chip = (label: string) =>
  screen.getByText(label).parentElement?.textContent;

/** Opens the Custom dates and returns the start input. */
async function openCustomStart() {
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  return screen.findByLabelText("Custom period start");
}

const chooseFromDropdown = (trigger: string, option: string) =>
  chooseFromMenu(screen.getByRole("button", { name: trigger }), option);

describe("DashboardAlertsWidget", () => {
  // Block body on purpose: a function returned from `beforeEach` runs as the
  // teardown, and `mockReset()` returns the mock.
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedPrepare.mockReset();
    // Released two days after the fixture list's latest alert date.
    mockedFreshness.mockReset().mockResolvedValue({
      latestAlertDate: "2026-10-16",
      updatedOn: "2026-10-18",
    });
    // Each new toast is "toast-1".
    mockedToaster.create.mockReset().mockReturnValue("toast-1");
    mockedToaster.update.mockReset();
    mockedToaster.dismiss.mockReset();
  });

  it("fetches the backend's window once and shows the new week in the headline and both panes", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();

    expect(screen.getByText("Integrated alerts in Guarapuava")).toBeTruthy();
    await screen.findByText(NEW_WEEK_FOOTER);

    // No dates: the backend's default is the 30 days to the latest alert
    // date, all the widget shows.
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith(aoi, undefined, "any");
    expect(kpi("New alerts")).toBe(
      "35.7ha of new alertsDETECTED 10 – 16 OCT 2026"
    );
    expect(kpi("Alerts since")).toBe(
      "105.7ha of alerts since 17 Sep17 SEP – 16 OCT 2026"
    );
    // The data dates sit at the right of the card's params row, level with
    // the "What was analyzed" toggle, outside the list's white card: the
    // release, then the latest alert date the pills count back from.
    const paramsRow = screen.getByRole("button", {
      name: "What was analyzed",
    }).parentElement!;
    expect(
      await within(paramsRow).findByText(
        "DATA UPDATED 18 OCT · ALERTS TO 16 OCT 2026"
      )
    ).toBeTruthy();
    expect(
      within(paramsRow).getByRole("img", { name: "About the alerts data" })
    ).toBeTruthy();
    // No pane header: the map lines up with the list; its full-screen
    // control is inside the map.
    expect(screen.queryByText(/· map/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "View map full screen" })
    ).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-10-10");
    expect(mapPane().dataset.end).toBe("2026-10-16");
    expect(mapPane().dataset.context).toBe("");
  });

  it("never retries a failed list and keeps a list fresh for three hours", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    // Retries are on by default here, so only the widget's own option can
    // turn them off: a blind retry would repeat a slow analytics job.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 3 } },
    });
    renderWidget({}, queryClient);
    await screen.findByText(NEW_WEEK_FOOTER);

    const [query] = queryClient
      .getQueryCache()
      .findAll({ queryKey: ["dashboard-alerts"] });
    expect(query.options.retry).toBe(false);
    expect(query.observers[0].options.staleTime).toBe(3 * 60 * 60 * 1000);
  });

  it("keeps the params chips behind the card's What was analyzed toggle, as an analysis card's", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);

    expect(screen.queryByText("AREA")).toBeNull();
    expect(screen.queryByText("CONFIDENCE")).toBeNull();

    const toggle = screen.getByRole("button", { name: "What was analyzed" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(chip("AREA")).toBe("AREAGuarapuava");
    expect(chip("DATA")).toBe("DATAIntegrated alerts");
    expect(chip("CONFIDENCE")).toBe("CONFIDENCEHigh · Highest");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("AREA")).toBeNull();
  });

  it("filters the cached rows per chip and re-dates the map without fetching again", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);

    // "Last 30 days" ends on the latest alert date (16 Oct), not today.
    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    expect(
      screen.getByText(
        "Showing 1–10 of 14 alert days · 105.7 ha in this period"
      )
    ).toBeTruthy();
    expect(
      screen.getByText(/Alert days from 17 Sep 2026 to 16 Oct 2026/)
    ).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-09-17");
    expect(mapPane().dataset.end).toBe("2026-10-16");

    // The tier changes the cells, the headline and the chip.
    await chooseFromDropdown("Confidence: All", "High");
    expect(
      screen.getByText("Showing 1–10 of 13 alert days · 85 ha in this period")
    ).toBeTruthy();
    expect(kpi("New alerts")).toContain("28.1ha of new alerts");
    expect(kpi("Alerts since")).toContain("85ha of alerts since 17 Sep");
    expect(
      screen.getByRole("button", { name: "Confidence: High" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "What was analyzed" }));
    expect(chip("CONFIDENCE")).toBe("CONFIDENCEHigh");

    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("asks again with the land filter, holding the rows meanwhile, and overlays natural lands", async () => {
    const narrowed = toAlertsList({
      ...ALERTS_LIST_WIRE,
      rows: ALERTS_LIST_WIRE.rows.slice(3, 5),
    });
    let resolveNarrowed: (list: typeof narrowed) => void = () => {};
    mockedFetch
      .mockResolvedValueOnce(toAlertsList(ALERTS_LIST_WIRE))
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveNarrowed = resolve))
      );
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);

    await chooseFromDropdown("Intersects: Any", "Natural lands");
    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(2));
    expect(mockedFetch.mock.calls[1][2]).toBe("natural_lands");
    // Held rows, dimmed, until the narrowed list lands; the map already
    // draws natural lands beneath the alerts.
    expect(screen.getByText(NEW_WEEK_FOOTER)).toBeTruthy();
    expect(
      screen
        .getByRole("table", { name: "Alert days" })
        .closest("[aria-busy='true']")
    ).toBeTruthy();
    expect(mapPane().dataset.context).toBe("natural_lands");
    expect(
      screen.getByText(/to 16 Oct 2026, on natural lands, newest first/)
    ).toBeTruthy();

    resolveNarrowed(narrowed);
    await screen.findByText("2 alert days · 27 ha in this period");

    // Natural forests: its own overlay, from the snapshot's entry.
    mockedFetch.mockResolvedValueOnce(narrowed);
    await chooseFromDropdown("Intersects: Natural lands", "Natural forests");
    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(3));
    expect(mockedFetch.mock.calls[2][2]).toBe("natural_forests");
    expect(mapPane().dataset.context).toBe("natural_forests");
    expect(screen.getByText(/on natural forests, newest first/)).toBeTruthy();

    // Any clears the overlay and asks for the unfiltered list (cached).
    await chooseFromDropdown("Intersects: Natural forests", "Any");
    expect(mapPane().dataset.context).toBe("");
    expect(mockedFetch).toHaveBeenCalledTimes(3);
  });

  it("downloads the rows on show, with the period, tier and area in the file", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    mockedDownload.mockReset();
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);

    await chooseFromDropdown("Confidence: All", "Highest");
    await chooseFromDropdown("Download", "Daily totals (CSV)");

    expect(mockedDownload).toHaveBeenCalledTimes(1);
    expect(mockedPrepare).not.toHaveBeenCalled();
    const [csv, filename] = mockedDownload.mock.calls[0];
    expect(filename).toBe(
      "integrated-alerts-guarapuava-2026-10-10-2026-10-16.csv"
    );
    expect(csv.split("\n")).toEqual([
      "alert_date,confidence,high_ha,highest_ha,total_ha,new",
      "2026-10-16,Highest,4.2,0.8,5,true",
      "2026-10-14,Highest,0,1.6,1.6,true",
      "2026-10-12,Highest,9.3,2.2,11.5,true",
      "2026-10-10,Highest,12.5,3,15.5,true",
    ]);
  });

  it("prepares the alert locations on show and saves the file, with a toast that follows it", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    const file = Promise.withResolvers<AlertLocationsFile>();
    mockedPrepare.mockReturnValue(file.promise);
    const clicked: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this.href);
      });
    try {
      renderWidget();
      await screen.findByText(NEW_WEEK_FOOTER);

      await chooseFromDropdown("Confidence: All", "High");
      await chooseFromDropdown("Download", "Alert locations (shapefile)");

      // The area's analytics id and the view on show: the new week, High.
      expect(mockedPrepare).toHaveBeenCalledTimes(1);
      expect(mockedPrepare.mock.calls[0][0]).toEqual({
        area: { type: "admin", id: "BRA.16.137" },
        range: { start: "2026-10-10", end: "2026-10-16" },
        confidence: "high",
        landFilter: "any",
        format: "shp",
      });
      // A toast follows the file; the Download button stays as it was.
      expect(mockedToaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "loading",
          title: "Preparing alert locations",
          description: "The shapefile saves when it is ready.",
          action: expect.objectContaining({ label: "Cancel" }),
        })
      );
      expect(
        screen
          .getByRole("button", { name: "Download" })
          .hasAttribute("disabled")
      ).toBe(false);

      await act(async () => {
        file.resolve({
          url: "https://results.s3.amazonaws.com/x.zip?sig=1",
          pointCount: 1_000_000,
          truncated: true,
        });
      });
      expect(clicked).toEqual(["https://results.s3.amazonaws.com/x.zip?sig=1"]);
      expect(mockedToaster.update).toHaveBeenCalledWith(
        "toast-1",
        expect.objectContaining({
          type: "success",
          title: "Saved 1,000,000 alert locations",
          description: "The file holds the newest alerts. The period has more.",
          action: undefined,
        })
      );
    } finally {
      click.mockRestore();
    }
  });

  it("turns the toast into a failure when the alert locations can't be prepared", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    mockedPrepare.mockRejectedValue(new Error("Export failed"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      renderWidget();
      await screen.findByText(NEW_WEEK_FOOTER);
      await chooseFromDropdown("Download", "Alert locations (CSV)");

      await waitFor(() =>
        expect(mockedToaster.update).toHaveBeenCalledWith(
          "toast-1",
          expect.objectContaining({ type: "error", title: "Download failed" })
        )
      );
    } finally {
      error.mockRestore();
    }
  });

  it.each<[string, (unmount: () => void) => void]>([
    [
      "its toast's Cancel is pressed",
      () => act(() => mockedToaster.create.mock.calls[0][0].action?.onClick()),
    ],
    ["the card goes", (unmount) => unmount()],
  ])(
    "drops a download in preparation when %s, and closes its toast",
    async (_case, drop) => {
      mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
      abortablePrepare();
      const { unmount } = renderWidget();
      await screen.findByText(NEW_WEEK_FOOTER);
      await chooseFromDropdown("Download", "Alert locations (CSV)");

      const signal = mockedPrepare.mock.calls[0][1];
      expect(signal.aborted).toBe(false);
      drop(unmount);
      expect(signal.aborted).toBe(true);
      await waitFor(() =>
        expect(mockedToaster.dismiss).toHaveBeenCalledWith("toast-1")
      );
      expect(mockedToaster.update).not.toHaveBeenCalled();
    }
  );

  it("offers no alert locations for an area the points endpoints don't take", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    const concessionConfig = {
      ...ALERTS_WIDGET_CONFIG,
      alerts: {
        aoi: {
          source: "logging",
          src_id: "77",
          subtype: "logging-concession",
          name: "Concession 77",
        },
      },
    };
    renderWidget({ widget: { ...widget, config: concessionConfig } });
    await screen.findByText(NEW_WEEK_FOOTER);

    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    const item = await screen.findByRole("menuitem", {
      name: "Alert locations (CSV)",
    });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(item);
    expect(mockedPrepare).not.toHaveBeenCalled();
  });

  it("counts back from the window's end, dating only the release, when neither the dataset's nor the area's latest date is known", async () => {
    mockedFetch.mockResolvedValue(
      toAlertsList({
        ...ALERTS_LIST_WIRE,
        latest_alert_date: null,
        data_to: null,
        end_date: "2026-10-19",
        new_week: { start_date: "2026-10-11", end_date: "2026-10-17" },
        rows: [],
      })
    );
    renderWidget();
    await screen.findByText("No alerts detected in this period.");

    expect(kpi("Alerts since")).toBe(
      "0ha of alerts since 20 Sep20 SEP – 19 OCT 2026"
    );
    expect(await screen.findByText("DATA UPDATED 18 OCT 2026")).toBeTruthy();
    expect(screen.queryByText(/ALERTS TO/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    expect(
      screen.getByText(/Alert days from 20 Sep 2026 to 19 Oct 2026/)
    ).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-09-20");
    expect(mapPane().dataset.end).toBe("2026-10-19");
    const start = await openCustomStart();
    expect(start.getAttribute("min")).toBe("2026-09-20");
    expect(start.getAttribute("max")).toBe("2026-10-19");
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("asks once more for a window reaching 30 days before the area's latest alert when the backend counted from today, keeping the rows on show", async () => {
    let resolveWider: (list: typeof LAGGING_WIDER) => void = () => {};
    mockedFetch
      .mockResolvedValueOnce(LAGGING)
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveWider = resolve))
      );
    renderWidget();
    await screen.findByText(LAGGING_FOOTER);

    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(2));
    expect(mockedFetch.mock.calls[0][1]).toBeUndefined();
    expect(mockedFetch.mock.calls[1][1]).toEqual({
      start: "2026-08-20",
      end: "2026-09-23",
    });
    // The rows already held stay on show, dimmed, while the wider window loads.
    const table = screen.getByRole("table", { name: "Alert days" });
    expect(table.closest("[aria-busy='true']")).toBeTruthy();
    expect(kpi("Alerts since")).toBe(
      "3ha of alerts since 20 Aug20 AUG – 18 SEP 2026"
    );

    resolveWider(LAGGING_WIDER);
    await waitFor(() =>
      expect(kpi("Alerts since")).toContain("7ha of alerts since 20 Aug")
    );
    expect(screen.getByText(LAGGING_FOOTER)).toBeTruthy();
    expect(table.closest("[aria-busy='true']")).toBeNull();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("shows the backend's 502 sentence with a Retry that fetches again", async () => {
    const sentence =
      "Integrated alerts data is unavailable right now. Please try again in a moment.";
    mockedFetch
      .mockRejectedValueOnce(new AlertsListError("unavailable", sentence))
      .mockResolvedValueOnce(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();

    await screen.findByText(sentence);
    expect(screen.queryByRole("group", { name: "Alerts since" })).toBeNull();
    // The map still draws the snapshot's own period.
    expect(mapPane().dataset.start).toBe("2026-09-16");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText(NEW_WEEK_FOOTER);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("re-dates the map once a typed custom range has settled, not for each date on the way, and never fetches for it", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);
    const start = await openCustomStart();

    // The dates open on the period on show, the new week. Typing
    // "07/10/2026" over "10/10/2026" passes through complete dates
    // of their own first; the list follows each, the map the last.
    fireEvent.change(start, { target: { value: "2026-10-03" } });
    fireEvent.change(start, { target: { value: "2026-10-05" } });
    fireEvent.change(start, { target: { value: "2026-10-07" } });
    expect(
      screen.getByText(/Alert days from 7 Oct 2026 to 16 Oct 2026/)
    ).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-10-10");

    await waitFor(() => expect(mapPane().dataset.start).toBe("2026-10-07"));
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("ignores a bound outside the 30 days to the latest alert date, and refuses an end before the start", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);
    const start = await openCustomStart();
    const end = screen.getByLabelText("Custom period end");

    const explainer = /Alert days from 10 Oct 2026 to 16 Oct 2026/;
    // "2026" being typed into the year passes through "0002".
    fireEvent.change(start, { target: { value: "0002-08-01" } });
    expect(screen.getByText(explainer)).toBeTruthy();
    fireEvent.change(end, { target: { value: "2027-01-01" } });
    expect(screen.getByText(explainer)).toBeTruthy();
    // 30 days before the latest alert date is as far as the widget looks.
    expect(start.getAttribute("min")).toBe("2026-09-17");
    fireEvent.change(start, { target: { value: "2026-09-16" } });
    expect(screen.getByText(explainer)).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-10-10");
    fireEvent.change(start, { target: { value: "2026-09-17" } });
    expect(
      screen.getByText(/Alert days from 17 Sep 2026 to 16 Oct 2026/)
    ).toBeTruthy();

    // An end before the start is refused, and said to be.
    fireEvent.change(start, { target: { value: "2026-10-12" } });
    fireEvent.change(end, { target: { value: "2026-10-08" } });
    expect(
      screen.getByText(/Alert days from 12 Oct 2026 to 16 Oct 2026/)
    ).toBeTruthy();
    expect(screen.getByText("End must be on or after start.")).toBeTruthy();
    fireEvent.change(end, { target: { value: "2026-10-14" } });
    expect(
      screen.getByText(/Alert days from 12 Oct 2026 to 14 Oct 2026/)
    ).toBeTruthy();
    expect(screen.queryByText("End must be on or after start.")).toBeNull();

    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the rows on show when the wider window fails, with the failure above them", async () => {
    mockedFetch
      .mockResolvedValueOnce(LAGGING)
      .mockRejectedValueOnce(new AlertsListError("unknown"));
    renderWidget();
    await screen.findByText(LAGGING_FOOTER);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load the alerts.");
    expect(screen.getByText(LAGGING_FOOTER)).toBeTruthy();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("retries a failed wider window and lets its rows replace the held ones", async () => {
    mockedFetch
      .mockResolvedValueOnce(LAGGING)
      .mockRejectedValueOnce(new AlertsListError("unknown"))
      .mockResolvedValueOnce(LAGGING_WIDER);
    renderWidget();
    await screen.findByText(LAGGING_FOOTER);

    const alert = await screen.findByRole("alert");
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(kpi("Alerts since")).toContain("7ha of alerts since 20 Aug")
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mockedFetch).toHaveBeenCalledTimes(3);
    // Both the failed and the retried call asked for the widened window.
    expect(mockedFetch.mock.calls[2][1]).toEqual(mockedFetch.mock.calls[1][1]);
    expect(mockedFetch.mock.calls[2][1]?.start).toBe("2026-08-20");
  });

  it("offers no Retry for an area the backend does not cover", async () => {
    mockedFetch.mockRejectedValue(
      new AlertsListError("rejected", "Area type not supported")
    );
    renderWidget();
    await screen.findByText("Area type not supported");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("fetches for a viewer too", async () => {
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget({ isOwner: false });
    await screen.findByText(NEW_WEEK_FOOTER);
    expect(screen.queryByLabelText("Remove from dashboard")).toBeNull();
  });

  it("dates only the alerts when the release date failed to load", async () => {
    mockedFreshness.mockRejectedValue(new Error("analytics API down"));
    mockedFetch.mockResolvedValue(toAlertsList(ALERTS_LIST_WIRE));
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);
    await waitFor(() => expect(mockedFreshness).toHaveBeenCalledTimes(1));
    await act(async () => {});

    expect(screen.getByText("ALERTS TO 16 OCT 2026")).toBeTruthy();
    expect(screen.queryByText(/DATA UPDATED/)).toBeNull();
  });

  it("shows no data dates when neither date is known", async () => {
    mockedFreshness.mockRejectedValue(new Error("analytics API down"));
    mockedFetch.mockResolvedValue(
      toAlertsList({ ...ALERTS_LIST_WIRE, latest_alert_date: null })
    );
    renderWidget();
    await screen.findByText(NEW_WEEK_FOOTER);
    await waitFor(() => expect(mockedFreshness).toHaveBeenCalledTimes(1));
    await act(async () => {});

    expect(screen.queryByText(/DATA UPDATED|ALERTS TO/)).toBeNull();
    expect(
      screen.queryByRole("img", { name: "About the alerts data" })
    ).toBeNull();
  });

  it("gives both dates their year when the release falls in the next one", async () => {
    mockedFreshness.mockResolvedValue({
      latestAlertDate: "2026-12-31",
      updatedOn: "2027-01-02",
    });
    mockedFetch.mockResolvedValue(
      toAlertsList({
        ...ALERTS_LIST_WIRE,
        latest_alert_date: "2026-12-31",
        data_to: "2026-12-31",
        start_date: "2026-12-02",
        end_date: "2026-12-31",
        new_week: { start_date: "2026-12-25", end_date: "2026-12-31" },
      })
    );
    renderWidget();

    expect(
      await screen.findByText("DATA UPDATED 2 JAN 2027 · ALERTS TO 31 DEC 2026")
    ).toBeTruthy();
  });

  it("prints its title and a pointer to the dashboard, fetching nothing", () => {
    renderWidget({ print: true });

    expect(screen.getByText("Integrated alerts in Guarapuava")).toBeTruthy();
    expect(
      screen.getByText(
        "Live integrated alerts: open the dashboard to see the list and map."
      )
    ).toBeTruthy();
    expect(mockedFetch).not.toHaveBeenCalled();
    expect(mockedFreshness).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "New alerts" })).toBeNull();
    expect(screen.queryByTestId("map-widget")).toBeNull();
  });

  it("shows a placeholder, and fetches nothing, for a config it cannot render", () => {
    renderWidget({
      widget: { ...widget, config: { alerts: { aoi: { source: "gadm" } } } },
    });
    expect(
      screen.getByText("This alerts widget can't be displayed.")
    ).toBeTruthy();
    expect(mockedFetch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("map-widget")).toBeNull();
  });
});
