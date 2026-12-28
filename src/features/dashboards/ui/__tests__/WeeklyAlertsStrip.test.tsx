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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../api/dashboards", () => ({
  fetchDashboardAlertsSummary: vi.fn(),
  listAnalysisTemplates: vi.fn(),
  applyAnalysisTemplate: vi.fn(),
  getDashboard: vi.fn(),
}));

vi.mock("../../api/analytics", () => ({
  fetchIntegratedAlertsFreshness: vi.fn(),
  fetchFiresFreshness: vi.fn(),
}));

vi.mock("../../api/fire-alerts", () => ({ fetchFireAlertsList: vi.fn() }));

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
}));

// Scrolling is DOM glue (covered in scrollToSection.test); the strip's part
// is asking for the right widget.
vi.mock("../scrollToSection", () => ({
  scrollToWidgetWhenRendered: vi.fn(),
  scrollToSectionWhenRendered: vi.fn(),
}));

import { toaster } from "@/src/shared/ui/toaster";
import {
  fetchFiresFreshness,
  fetchIntegratedAlertsFreshness,
} from "../../api/analytics";
import { fetchFireAlertsList } from "../../api/fire-alerts";
import {
  applyAnalysisTemplate,
  fetchDashboardAlertsSummary,
  getDashboard,
  listAnalysisTemplates,
} from "../../api/dashboards";
import {
  DashboardResponseSchema,
  type AnalysisTemplate,
  type Dashboard,
  type SectionFromTemplateResponse,
} from "../../api/schemas";
import type { AlertsSummary } from "../../lib/alerts-summary";
import { dashboardKeys, useDashboard } from "../dashboardQueries";
import {
  scrollToSectionWhenRendered,
  scrollToWidgetWhenRendered,
} from "../scrollToSection";
import { useApplyAnalysisTemplate } from "../useApplyAnalysisTemplate";
import WeeklyAlertsStrip from "../WeeklyAlertsStrip";

const mockedSummary = vi.mocked(fetchDashboardAlertsSummary);
const mockedFreshness = vi.mocked(fetchIntegratedAlertsFreshness);
const mockedTemplates = vi.mocked(listAnalysisTemplates);
const mockedApply = vi.mocked(applyAnalysisTemplate);

const period = { startDate: "2026-11-07", endDate: "2026-11-13" };

const summaryWith = (areaHa: Record<string, number>): AlertsSummary => ({
  ...period,
  assessedCount: Object.keys(areaHa).length,
  newAlertAreaHa: areaHa,
});

const template = (name: string): AnalysisTemplate => ({
  name,
  label: name,
  args_schema: {},
  widgets: [],
});

const alertsWidget = (id: string, sectionId: string | null = null) => ({
  id,
  position: 0,
  widget_type: "alerts",
  section_id: sectionId,
  config: {},
  created_at: "2026-11-16T00:00:00Z",
});

// What GET /api/dashboards/:id sends, parsed the way the page parses it: an
// area and an integrated alerts chart (the summary covers only dashboards
// with one), plus any extra widgets and sections.
const dashboardWith = (
  extraWidgets: object[] = [],
  sections: object[] = []
): Dashboard =>
  DashboardResponseSchema.parse({
    id: "d1",
    user_id: "u1",
    name: "Bolivia Alert Overlay Analysis",
    is_public: false,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
    aois: [
      {
        id: "a1",
        position: 0,
        source: "gadm",
        src_id: "BOL",
        subtype: "country",
        name: "Bolivia",
      },
    ],
    sections,
    widgets: [
      {
        id: "w-chart",
        position: 0,
        widget_type: "insight",
        created_at: "2026-10-01T00:00:00Z",
        insight: {
          id: "i1",
          charts: [{ id: "c1", chart_data: null, dataset_id: 11 }],
        },
      },
      ...extraWidgets,
    ],
  });

const section = (id: string, position: number) => ({
  id,
  title: `Section ${id}`,
  position,
  created_at: "2026-10-01T00:00:00Z",
});

/**
 * The strip as the page mounts it: the dashboard read from the detail cache,
 * so a template's response (written there) reaches the strip as it does on
 * the page.
 */
function StripOnPage({ isOwner }: { isOwner: boolean }) {
  const { data } = useDashboard("d1");
  return data ? <WeeklyAlertsStrip dashboard={data} isOwner={isOwner} /> : null;
}

/** Another surface applying a template, as the footer's cards do. */
function OtherTemplateCard() {
  const apply = useApplyAnalysisTemplate("d1");
  return (
    <button type="button" onClick={() => apply.mutate("post-2020-forest-loss")}>
      Other template
    </button>
  );
}

const renderStrip = (
  target: Dashboard = dashboardWith(),
  {
    isOwner = true,
    beside,
  }: { isOwner?: boolean; beside?: React.ReactNode } = {}
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(dashboardKeys.detail("d1"), target);
  vi.mocked(getDashboard).mockResolvedValue(target);
  return render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider value={defaultSystem}>
        <StripOnPage isOwner={isOwner} />
        {beside}
      </ChakraProvider>
    </QueryClientProvider>
  );
};

const strip = () => screen.getByRole("status");

/** Lets the freshness and registry requests settle, whichever way they go. */
const settle = () => act(async () => {});

// Neither View nor Add: Dismiss is the strip's only button.
const expectOnlyDismiss = () =>
  expect(
    screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))
  ).toEqual(["Dismiss alerts notice"]);

describe("WeeklyAlertsStrip", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockedSummary.mockResolvedValue(summaryWith({ d1: 142.3 }));
    mockedFreshness.mockResolvedValue({
      latestAlertDate: "2026-11-13",
      updatedOn: "2026-11-15",
    });
    mockedTemplates.mockResolvedValue([
      template("nrt-monitoring"),
      template("post-2020-forest-loss"),
    ]);
  });

  it("announces the period's alert area, its confidence and when the data was updated", async () => {
    renderStrip();

    expect(
      await screen.findByText("142 ha of new integrated alerts, Nov 7–13")
    ).toBeTruthy();
    expect(
      await screen.findByText(
        "· High and Highest confidence alerts · Data updated Nov 15"
      )
    ).toBeTruthy();
    expect(strip().textContent).not.toMatch(/can be updated|Ask the assistant/);
    expect(mockedSummary).toHaveBeenCalledWith(["d1"]);
  });

  it("leaves the data updated date out when it failed to load", async () => {
    mockedFreshness.mockRejectedValue(new Error("analytics API down"));
    renderStrip();

    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    await waitFor(() => expect(mockedFreshness).toHaveBeenCalledTimes(1));
    await settle();
    expect(
      screen.getByText("· High and Highest confidence alerts")
    ).toBeTruthy();
    expect(strip().textContent).not.toMatch(/Data updated/);
  });

  it("links to the first alerts list on screen, for a viewer too, without asking for templates", async () => {
    renderStrip(
      dashboardWith(
        [alertsWidget("w-in-s2", "s2"), alertsWidget("w-in-s1", "s1")],
        [section("s2", 1), section("s1", 0)]
      ),
      { isOwner: false }
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "View alerts list" })
    );
    expect(scrollToWidgetWhenRendered).toHaveBeenCalledWith("w-in-s1");
    expect(
      screen.queryByRole("button", { name: "Add monitoring section" })
    ).toBeNull();
    expect(mockedTemplates).not.toHaveBeenCalled();
  });

  it("offers the owner of a dashboard without an alerts list the Near real-time monitoring template, then links to its list", async () => {
    let respond!: (response: SectionFromTemplateResponse) => void;
    mockedApply.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      })
    );
    renderStrip();

    const add = await screen.findByRole("button", {
      name: "Add monitoring section",
    });
    fireEvent.click(add);
    const adding = await screen.findByRole("button", { name: "Adding…" });
    expect(mockedApply).toHaveBeenCalledWith("d1", "nrt-monitoring");
    expect((adding as HTMLButtonElement).disabled).toBe(true);

    await act(async () =>
      respond({
        section_id: "s-new",
        widget_ids: ["w-new"],
        warnings: [],
        dashboard: dashboardWith(
          [alertsWidget("w-new", "s-new")],
          [section("s-new", 0)]
        ),
      })
    );

    // The hook scrolls to the new section; the strip now links to its list.
    expect(scrollToSectionWhenRendered).toHaveBeenCalledWith("s-new");
    fireEvent.click(
      await screen.findByRole("button", { name: "View alerts list" })
    );
    expect(scrollToWidgetWhenRendered).toHaveBeenCalledWith("w-new");
    expect(screen.queryByRole("button", { name: "Adding…" })).toBeNull();
  });

  it("offers Add again, with the hook's error toast, when the template fails", async () => {
    mockedApply.mockRejectedValue(
      Object.assign(new Error("Bad gateway"), { status: 502 })
    );
    renderStrip();

    fireEvent.click(
      await screen.findByRole("button", { name: "Add monitoring section" })
    );

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" })
      )
    );
    const add = await screen.findByRole("button", {
      name: "Add monitoring section",
    });
    expect((add as HTMLButtonElement).disabled).toBe(false);
  });

  it("holds Add, under its own label, while another template applies", async () => {
    mockedApply.mockReturnValue(new Promise(() => {}));
    renderStrip(dashboardWith(), { beside: <OtherTemplateCard /> });
    await screen.findByRole("button", { name: "Add monitoring section" });

    fireEvent.click(screen.getByRole("button", { name: "Other template" }));

    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Add monitoring section",
          }) as HTMLButtonElement
        ).disabled
      ).toBe(true)
    );
    expect(screen.queryByRole("button", { name: "Adding…" })).toBeNull();
    expect(mockedApply).toHaveBeenCalledTimes(1);
  });

  it("offers nothing to a viewer of a dashboard without an alerts list", async () => {
    renderStrip(dashboardWith(), { isOwner: false });

    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    await settle();
    expectOnlyDismiss();
    expect(mockedTemplates).not.toHaveBeenCalled();
  });

  it("offers nothing when the registry failed to load", async () => {
    mockedTemplates.mockRejectedValue(new Error("registry down"));
    renderStrip();

    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    await waitFor(() => expect(mockedTemplates).toHaveBeenCalledTimes(1));
    await settle();
    expectOnlyDismiss();
  });

  it("renders nothing, and asks for nothing more, for a dashboard without alerts", async () => {
    mockedSummary.mockResolvedValue(summaryWith({}));

    const { container } = renderStrip();

    await waitFor(() => expect(mockedSummary).toHaveBeenCalledTimes(1));
    await settle();
    expect(container.textContent).toBe("");
    expect(mockedFreshness).not.toHaveBeenCalled();
    expect(mockedTemplates).not.toHaveBeenCalled();
  });

  it("stays dismissed for the period across remounts, in this browser", async () => {
    const first = renderStrip();
    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss alerts notice" })
    );
    expect(screen.queryByRole("status")).toBeNull();
    first.unmount();

    const second = renderStrip();
    await waitFor(() => expect(mockedSummary).toHaveBeenCalledTimes(2));
    expect(second.container.textContent).toBe("");
    expect(localStorage.getItem("gnw_dashboard_alerts_dismissed:d1")).toBe(
      "2026-11-13"
    );
  });

  it("returns once a new period arrives", async () => {
    localStorage.setItem("gnw_dashboard_alerts_dismissed:d1", "2026-11-06");

    renderStrip();

    expect(
      await screen.findByText("142 ha of new integrated alerts, Nov 7–13")
    ).toBeTruthy();
  });
});

// Each day of the week to Nov 15 has 9 low, 2 nominal and 3 high detections,
// and the day before it has some that must not count.
const fireList = (perDay = { nominal: 2, high: 3 }) => ({
  latestAlertDate: "2026-11-15",
  window: { start: "2026-10-17", end: "2026-11-15" },
  newDay: { start: "2026-11-15", end: "2026-11-15" },
  rows: [15, 14, 13, 12, 11, 10, 9, 8].map((day) => ({
    date: `2026-11-${String(day).padStart(2, "0")}`,
    low: 9,
    ...perDay,
    total: 9 + perDay.nominal + perDay.high,
    isNew: day === 15,
  })),
});

const firesWidget = {
  id: "w-fires",
  position: 1,
  widget_type: "fire_alerts",
  section_id: null,
  config: {},
  created_at: "2026-11-16T00:00:00Z",
};

const FIRES_HEADLINE = "35 new fire alerts (VIIRS), Nov 9–15";

describe("WeeklyAlertsStrip with the viirs flag", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?ff=viirs");
    localStorage.clear();
    vi.clearAllMocks();
    mockedSummary.mockResolvedValue(summaryWith({ d1: 142.3 }));
    mockedFreshness.mockResolvedValue({
      latestAlertDate: "2026-11-13",
      updatedOn: "2026-11-15",
    });
    vi.mocked(fetchFiresFreshness).mockResolvedValue({
      latestAlertDate: "2026-11-15",
      updatedOn: "2026-11-16",
    });
    vi.mocked(fetchFireAlertsList).mockResolvedValue(fireList());
    mockedTemplates.mockResolvedValue([
      template("nrt-monitoring"),
      template("fires-nrt-monitoring"),
    ]);
  });

  afterEach(() => window.history.replaceState({}, "", "/"));

  it("adds a fires line that links to the fires widget", async () => {
    renderStrip(dashboardWith([alertsWidget("w-list"), firesWidget]));

    expect(await screen.findByText(FIRES_HEADLINE)).toBeTruthy();
    expect(
      await screen.findByText(
        "· High and highest confidence · Data updated Nov 15"
      )
    ).toBeTruthy();
    expect(
      await screen.findByText(
        "· High and nominal confidence · Data updated Nov 16"
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View fire alerts" }));
    expect(scrollToWidgetWhenRendered).toHaveBeenCalledWith("w-fires");
    fireEvent.click(
      screen.getByRole("button", { name: "View integrated alerts" })
    );
    expect(scrollToWidgetWhenRendered).toHaveBeenCalledWith("w-list");
    expect(
      screen.queryByRole("button", { name: "Add fire alerts monitoring" })
    ).toBeNull();
  });

  it("offers the owner of a dashboard without fires the template, and adds it", async () => {
    mockedApply.mockReturnValue(new Promise(() => {}));
    renderStrip();

    fireEvent.click(
      await screen.findByRole("button", { name: "Add fire alerts monitoring" })
    );

    await waitFor(() =>
      expect(mockedApply).toHaveBeenCalledWith("d1", "fires-nrt-monitoring")
    );
  });

  it("shows a viewer the fires count without an add button", async () => {
    renderStrip(dashboardWith(), { isOwner: false });

    await screen.findByText(FIRES_HEADLINE);
    await settle();
    expectOnlyDismiss();
  });

  it("shows fires alone, with one dismiss for the period", async () => {
    mockedSummary.mockResolvedValue(summaryWith({}));
    renderStrip(dashboardWith([firesWidget]));

    await screen.findByText(FIRES_HEADLINE);
    expect(strip().textContent).not.toMatch(/integrated alerts/);
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss alerts notice" })
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(localStorage.getItem("gnw_dashboard_alerts_dismissed:d1")).toBe(
      "2026-11-13"
    );
  });

  it("asks for no fires without either Integrated news or fires on the dashboard", async () => {
    mockedSummary.mockResolvedValue(summaryWith({}));

    const { container } = renderStrip();

    await waitFor(() => expect(mockedSummary).toHaveBeenCalledTimes(1));
    await settle();
    expect(container.textContent).toBe("");
    expect(fetchFireAlertsList).not.toHaveBeenCalled();
  });

  it("shows no fires line when the week had no high or nominal fires", async () => {
    vi.mocked(fetchFireAlertsList).mockResolvedValue(
      fireList({ nominal: 0, high: 0 })
    );
    renderStrip(dashboardWith([firesWidget]));

    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    await settle();
    expect(strip().textContent).not.toMatch(/fire/i);
  });

  it("is unchanged with the flag off", async () => {
    window.history.replaceState({}, "", "/");
    renderStrip(dashboardWith([alertsWidget("w-list"), firesWidget]));

    await screen.findByRole("button", { name: "View alerts list" });
    await settle();
    expect(strip().textContent).not.toMatch(/fire/i);
    expect(fetchFireAlertsList).not.toHaveBeenCalled();
  });

  const inArea = (source: string, subtype: string): Dashboard => {
    const dashboard = dashboardWith();
    return { ...dashboard, aois: [{ ...dashboard.aois[0], source, subtype }] };
  };

  it("asks for no fires in an area without fire data", async () => {
    renderStrip(inArea("wdpa", "protected-area"));

    await screen.findByText("142 ha of new integrated alerts, Nov 7–13");
    await settle();
    expect(fetchFireAlertsList).not.toHaveBeenCalled();
    expect(strip().textContent).not.toMatch(/fire/i);
  });

  // The template cards don't cover custom areas yet, the fire data does.
  it("counts fires in a custom area without offering the template", async () => {
    renderStrip(inArea("custom", "custom-area"));

    await screen.findByText(FIRES_HEADLINE);
    await settle();
    expect(
      screen.queryByRole("button", { name: "Add fire alerts monitoring" })
    ).toBeNull();
  });
});
