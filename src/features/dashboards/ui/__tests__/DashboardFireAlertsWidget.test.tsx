// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../api/fire-alerts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/fire-alerts")>()),
  fetchFireAlertsList: vi.fn(),
}));

// The browser save is DOM glue; the test reads what would be saved.
vi.mock("@/src/shared/lib/csv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/shared/lib/csv")>()),
  downloadCsv: vi.fn(),
}));

// The integrated alerts' release date belongs to that card only.
vi.mock("../../api/analytics", () => ({
  fetchIntegratedAlertsFreshness: vi.fn(),
}));

// The map pane's body is MapLibre's; a stub that exposes the layer it was
// given (its tiles and period) is what this test needs.
vi.mock("../DashboardMapWidget", () => ({
  default: ({
    layer,
  }: {
    layer: { tileUrl: string; startDate?: string; endDate?: string };
  }) => (
    <div
      data-testid="map-widget"
      data-start={layer.startDate ?? ""}
      data-end={layer.endDate ?? ""}
      data-tiles={layer.tileUrl}
    />
  ),
}));

import { AlertsListError } from "../../api/alerts";
import {
  FireAlertsListResponseSchema,
  fetchFireAlertsList,
  toFireAlertsList,
} from "../../api/fire-alerts";
import { fetchIntegratedAlertsFreshness } from "../../api/analytics";
import {
  FIRE_ALERTS_LIST_WIRE,
  FIRE_ALERTS_WIDGET_CONFIG,
} from "../../api/__tests__/fixtures";
import type { DashboardWidget } from "../../api/schemas";
import type { FireAlertsList } from "../../lib/fireAlertsWidgets";
import { downloadCsv } from "@/src/shared/lib/csv";
import DashboardFireAlertsWidget from "../DashboardFireAlertsWidget";
import { CUSTOM_SETTLE_MS } from "../useAlertsPeriod";
import { chooseFromMenu } from "./chakraMenu";

const mockedFetch = vi.mocked(fetchFireAlertsList);
const mockedFreshness = vi.mocked(fetchIntegratedAlertsFreshness);
const mockedDownload = vi.mocked(downloadCsv);

const listFor = (overrides: Partial<typeof FIRE_ALERTS_LIST_WIRE> = {}) =>
  toFireAlertsList(
    FireAlertsListResponseSchema.parse({
      ...FIRE_ALERTS_LIST_WIRE,
      ...overrides,
    })
  );
const LIST = listFor();

const widget: DashboardWidget = {
  id: "w-fires",
  position: 1,
  widget_type: "fire_alerts",
  config: FIRE_ALERTS_WIDGET_CONFIG,
  created_at: "2026-12-14T00:00:00Z",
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

const NEW_DAY_FOOTER = "1 day with detections · 15 detections in this period";

const THIRTY_DAYS_FOOTER =
  "Showing 1–10 of 30 days · 17 days with detections · 150 detections in this period";

function renderWidget(
  overrides: Partial<
    React.ComponentProps<typeof DashboardFireAlertsWidget>
  > = {},
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <DashboardFireAlertsWidget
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

/** Waits past the custom range's settle time, with a margin. */
const pastSettle = () =>
  act(
    () => new Promise((resolve) => setTimeout(resolve, CUSTOM_SETTLE_MS + 150))
  );

/** Opens the Custom dates and returns the start input. */
async function openCustomStart() {
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  return screen.findByLabelText("Custom period start");
}

describe("DashboardFireAlertsWidget", () => {
  // Block body on purpose: a function returned from `beforeEach` runs as the
  // teardown, and `mockReset()` returns the mock.
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedFreshness.mockReset();
    mockedDownload.mockReset();
  });

  it("fetches the backend's period once and shows the new day in both panes", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();

    await screen.findByText(NEW_DAY_FOOTER);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith(aoi, undefined);
    expect(screen.getByText("Fire alerts in Guarapuava")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "New detections" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(mapPane().dataset.tiles).toBe(
      "https://tiles.globalforestwatch.org/nasa_viirs_fire_alerts/datashader/dynamic/{z}/{x}/{y}.png?start_date=2026-12-13&end_date=2026-12-13"
    );
  });

  it("dates the map to the snapshot's own period while the first list loads", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));
    renderWidget();
    expect(mapPane().dataset.start).toBe("2026-11-14");
    expect(mapPane().dataset.tiles).toContain(
      "start_date=2026-11-14&end_date=2026-12-13"
    );
  });

  it("never retries a failed list and keeps a list fresh for three hours", async () => {
    mockedFetch.mockResolvedValue(LIST);
    // Retries are on by default here, so only the widget's own option can
    // turn them off.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 3 } },
    });
    renderWidget({}, queryClient);
    await screen.findByText(NEW_DAY_FOOTER);

    const [query] = queryClient
      .getQueryCache()
      .findAll({ queryKey: ["dashboard-fire-alerts"] });
    expect(query.options.retry).toBe(false);
    expect(query.observers[0].options.staleTime).toBe(3 * 60 * 60 * 1000);
  });

  it("says only how far the alerts reach, with the daily tooltip, and never asks for the integrated release", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText("ALERTS TO 13 DEC 2026");
    expect(
      screen.getByRole("img", { name: "About the fire alerts data" })
    ).toBeTruthy();
    expect(mockedFreshness).not.toHaveBeenCalled();
  });

  it("filters the cached rows per chip and re-dates the map without fetching again", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    const headline = [kpi("New detections"), kpi("Detections since")];
    expect(headline[0]).toContain("15new detections");

    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    expect(screen.getByText(THIRTY_DAYS_FOOTER)).toBeTruthy();
    expect(mapPane().dataset.start).toBe("2026-11-14");
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    // The headline is fixed whatever the chip.
    expect([kpi("New detections"), kpi("Detections since")]).toEqual(headline);
  });

  it("draws only the high confidence detections under High, and all of them again under All", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    await chooseFromMenu(
      screen.getByRole("button", { name: "Confidence: All" }),
      "High"
    );
    expect(mapPane().dataset.tiles).toContain("high_confidence_only=true");
    expect(
      screen.getByText(/1 day with detections · 2 detections/)
    ).toBeTruthy();

    await chooseFromMenu(
      screen.getByRole("button", { name: "Confidence: High" }),
      "All"
    );
    expect(mapPane().dataset.tiles).not.toContain("high_confidence_only");
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("downloads every day on show, quiet days at zero, with every level and the total under All", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    await chooseFromMenu(
      screen.getByRole("button", { name: "Download" }),
      "Daily totals (CSV)"
    );

    expect(mockedDownload).toHaveBeenCalledTimes(1);
    const [csv, filename] = mockedDownload.mock.calls[0];
    expect(filename).toBe("fire-alerts-guarapuava-2026-11-14-2026-12-13.csv");
    const lines = csv.split("\n");
    // The header and all 30 days, past the table's first page.
    expect(lines).toHaveLength(1 + 30);
    expect(lines.slice(0, 3)).toEqual([
      "alert_date,low,nominal,high,total,new",
      "2026-12-13,3,10,2,15,true",
      "2026-12-12,0,0,0,0,false",
    ]);
    expect(lines[30]).toBe("2026-11-14,2,6,2,10,false");
  });

  it("downloads only the High column under High, the days without any still listed", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    await chooseFromMenu(
      screen.getByRole("button", { name: "Confidence: All" }),
      "High"
    );
    await chooseFromMenu(
      screen.getByRole("button", { name: "Download" }),
      "Daily totals (CSV)"
    );

    const [csv, filename] = mockedDownload.mock.calls[0];
    expect(filename).toBe("fire-alerts-guarapuava-2026-11-14-2026-12-13.csv");
    const lines = csv.split("\n");
    expect(lines).toHaveLength(1 + 30);
    expect(lines.slice(0, 5)).toEqual([
      "alert_date,high,new",
      "2026-12-13,2,true",
      "2026-12-12,0,false",
      "2026-12-11,0,false",
      "2026-12-10,1,false",
    ]);
  });

  it("asks once for a window covering a settled custom range that starts before the rows, keeping them on show", async () => {
    let resolveWider: (list: FireAlertsList) => void = () => {};
    mockedFetch
      .mockResolvedValueOnce(LIST)
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveWider = resolve))
      );
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    const start = await openCustomStart();
    fireEvent.change(start, { target: { value: "2026-11-01" } });
    // Not while typing: only once the range has stood still.
    expect(mockedFetch).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(2));
    expect(mockedFetch.mock.calls[1]).toEqual([
      aoi,
      { start: "2026-11-01", end: "2026-12-13" },
    ]);
    // The rows already held stay on show, dimmed, while the wider window loads.
    const table = screen.getByRole("table", { name: "Fire alert days" });
    expect(table.closest("[aria-busy='true']")).toBeTruthy();

    resolveWider(listFor({ start_date: "2026-11-01" }));
    await waitFor(() => expect(table.closest("[aria-busy='true']")).toBeNull());
    await pastSettle();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("fetches nothing for a custom range inside the rows already fetched", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    const start = await openCustomStart();
    fireEvent.change(start, { target: { value: "2026-12-05" } });
    await waitFor(() => expect(mapPane().dataset.start).toBe("2026-12-05"));
    await pastSettle();
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("fetches nothing for a custom range left for a preset before it settled", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    const start = await openCustomStart();
    fireEvent.change(start, { target: { value: "2026-11-01" } });
    fireEvent.keyDown(start, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));
    await pastSettle();
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mapPane().dataset.start).toBe("2026-11-14");
  });

  it("does not ask again when the backend raises the start of the window it was asked for", async () => {
    mockedFetch
      .mockResolvedValueOnce(LIST)
      // The data's first day, one day later than the widget's rule.
      .mockResolvedValueOnce(listFor({ start_date: "2025-12-16" }));
    renderWidget();
    await screen.findByText(NEW_DAY_FOOTER);

    const start = await openCustomStart();
    fireEvent.change(start, { target: { value: "2025-12-15" } });
    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(2));
    expect(mockedFetch.mock.calls[1][1]).toEqual({
      start: "2025-12-15",
      end: "2026-12-13",
    });
    await pastSettle();
    await pastSettle();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("shows the backend's 502 sentence with a Retry that fetches again", async () => {
    const sentence =
      "Fire alerts data is unavailable right now. Please try again in a moment.";
    mockedFetch
      .mockRejectedValueOnce(new AlertsListError("unavailable", sentence))
      .mockResolvedValueOnce(LIST);
    renderWidget();

    await screen.findByText(sentence);
    // The map still draws the snapshot's own period.
    expect(mapPane().dataset.start).toBe("2026-11-14");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText(NEW_DAY_FOOTER);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the owner's title", async () => {
    mockedFetch.mockResolvedValue(LIST);
    renderWidget({
      widget: {
        ...widget,
        config: { ...FIRE_ALERTS_WIDGET_CONFIG, title: "Fires near the park" },
      },
    });
    expect(await screen.findByText("Fires near the park")).toBeTruthy();
  });

  it("prints its title and a pointer to the dashboard, fetching nothing", () => {
    renderWidget({ print: true });
    expect(screen.getByText("Fire alerts in Guarapuava")).toBeTruthy();
    expect(
      screen.getByText(
        "Live fire alerts: open the dashboard to see the list and map."
      )
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("shows a placeholder, and fetches nothing, for a config it cannot render", () => {
    renderWidget({ widget: { ...widget, config: { alerts: {} } } });
    expect(
      screen.getByText("This fire alerts widget can't be displayed.")
    ).toBeTruthy();
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
