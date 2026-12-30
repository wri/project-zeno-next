// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/src/shared/lib/i18n";
import type { Dashboard } from "../../api/schemas";
import { useDashboardAlertsSummary } from "../../hooks/useDashboardAlertsSummary";
import { useDashboardFireAlertsSummary } from "../../hooks/useDashboardFireAlertsSummary";
import { useIntegratedAlertsFreshness } from "../../hooks/useIntegratedAlertsFreshness";
import DashboardsPage from "../DashboardsPage";
import { useDashboards } from "../dashboardQueries";

vi.mock("../dashboardQueries", () => ({ useDashboards: vi.fn() }));
vi.mock("../../hooks/useDashboardAlertsSummary", () => ({
  useDashboardAlertsSummary: vi.fn(),
}));
vi.mock("../../hooks/useDashboardFireAlertsSummary", () => ({
  useDashboardFireAlertsSummary: vi.fn(() => ({
    data: undefined,
    isLoading: false,
  })),
}));
vi.mock("../../hooks/useIntegratedAlertsFreshness", () => ({
  useIntegratedAlertsFreshness: vi.fn(),
}));
vi.mock("../../hooks/useFiresFreshness", () => ({
  useFiresFreshness: vi.fn(() => ({ data: undefined, isLoading: false })),
}));
vi.mock("../NewDashboardScreen", () => ({ NewDashboardScreen: () => null }));
vi.mock("../DashboardsAlertsOverview", () => ({
  default: ({ loading }: { loading: boolean }) => (
    <div data-testid="overview" data-loading={String(loading)} />
  ),
}));
vi.mock("../DashboardCard", () => ({
  default: ({
    dashboard,
    alerts,
    alertSources,
  }: {
    dashboard: Dashboard;
    alerts: string;
    alertSources?: number;
  }) => (
    <div
      data-testid="dashboard-card"
      data-alerts={alerts}
      data-sources={alertSources}
    >
      {dashboard.name}
    </div>
  ),
}));

const dashboard = (id: string): Dashboard => ({
  id,
  user_id: "u1",
  name: `Dashboard ${id}`,
  is_public: false,
  eligible_for_subscription: false,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-20T00:00:00Z",
  aois: [],
  sections: [],
  widgets: [],
});

const listState = (state: { data?: Dashboard[]; isLoading: boolean }) =>
  vi
    .mocked(useDashboards)
    .mockReturnValue({ isError: false, ...state } as ReturnType<
      typeof useDashboards
    >);

const alertsState = (summaryLoading: boolean, freshnessLoading = false) => {
  vi.mocked(useDashboardAlertsSummary).mockReturnValue({
    data: undefined,
    isLoading: summaryLoading,
  } as ReturnType<typeof useDashboardAlertsSummary>);
  vi.mocked(useIntegratedAlertsFreshness).mockReturnValue({
    data: undefined,
    isLoading: freshnessLoading,
  } as ReturnType<typeof useIntegratedAlertsFreshness>);
};

const renderPage = () =>
  render(
    <ChakraProvider value={defaultSystem}>
      <DashboardsPage />
    </ChakraProvider>
  );

const skeletons = () => screen.queryAllByTestId("dashboard-card-skeleton");
const cards = () => screen.queryAllByTestId("dashboard-card");

describe("DashboardsPage reveal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a row of card skeletons while the list loads", () => {
    listState({ data: undefined, isLoading: true });
    alertsState(false);
    renderPage();

    expect(skeletons()).toHaveLength(4);
    expect(cards()).toHaveLength(0);
    expect(screen.getByText("Loading dashboards...")).toBeTruthy();
  });

  it.each([
    ["the summary", true, false],
    ["the dates", false, true],
  ])(
    "holds one skeleton per card while %s load",
    (_, summaryLoading, freshnessLoading) => {
      listState({ data: [dashboard("a"), dashboard("b")], isLoading: false });
      alertsState(summaryLoading, freshnessLoading);
      renderPage();

      expect(skeletons()).toHaveLength(2);
      expect(cards()).toHaveLength(0);
    }
  );

  it("shows the cards after the wait, their badges still loading", () => {
    listState({ data: [dashboard("a"), dashboard("b")], isLoading: false });
    alertsState(true);
    renderPage();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(skeletons()).toHaveLength(0);
    expect(cards()).toHaveLength(2);
    expect(cards()[0].getAttribute("data-alerts")).toBe("loading");
  });

  it("shows the cards at once when the alerts have settled, failed or not", () => {
    listState({ data: [dashboard("a"), dashboard("b")], isLoading: false });
    alertsState(false);
    renderPage();

    expect(skeletons()).toHaveLength(0);
    expect(cards()).toHaveLength(2);
  });
});

describe("DashboardsPage in the chosen language", () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("switches its labels with the UI language, keeping the list on show", async () => {
    // Over a page, so the pagination shows too.
    const many = Array.from({ length: 13 }, (_, i) => dashboard(String(i)));
    listState({ data: many, isLoading: false });
    alertsState(false);
    renderPage();
    expect(screen.getByText("My dashboards")).toBeTruthy();

    await act(() => i18n.changeLanguage("es"));

    expect(screen.getByText("Mis tableros")).toBeTruthy();
    expect(screen.getByText("Crear nuevo tablero")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Página siguiente" })
    ).toBeTruthy();
    // The names people gave their dashboards stay as typed.
    expect(screen.getByText("Dashboard 0")).toBeTruthy();
  });

  it("shows its loading state in the chosen language", async () => {
    await act(() => i18n.changeLanguage("fr"));
    listState({ data: undefined, isLoading: true });
    alertsState(false);
    renderPage();

    expect(screen.getByText("Chargement des tableaux de bord…")).toBeTruthy();
  });
});

describe("DashboardsPage badges with fires", () => {
  const ids = ["both", "fires", "integrated", "neither"];
  const integratedData = {
    startDate: "2026-11-07",
    endDate: "2026-11-13",
    assessedCount: 4,
    newAlertAreaHa: { both: 1, integrated: 1 },
  };
  const firesData = {
    start_date: "2026-11-09",
    end_date: "2026-11-15",
    dashboards: {
      both: { fire_alerts: 2, errors: {} },
      fires: { fire_alerts: 3, errors: {} },
    },
  };
  type State = { data?: unknown; isLoading?: boolean };

  const show = (
    url: string,
    integrated: State = { data: integratedData },
    fires: State = { data: firesData }
  ) => {
    window.history.replaceState({}, "", url);
    listState({ data: ids.map(dashboard), isLoading: false });
    alertsState(false);
    vi.mocked(useDashboardAlertsSummary).mockReturnValue({
      isLoading: false,
      ...integrated,
    } as ReturnType<typeof useDashboardAlertsSummary>);
    vi.mocked(useDashboardFireAlertsSummary).mockReturnValue({
      isLoading: false,
      ...fires,
    } as ReturnType<typeof useDashboardFireAlertsSummary>);
    vi.useFakeTimers();
    renderPage();
    // Past the wait, so the cards show whatever is still loading.
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    return Object.fromEntries(
      cards().map((card) => [
        card.textContent,
        [card.dataset.alerts, card.dataset.sources],
      ])
    );
  };
  const overviewLoading = () => screen.getByTestId("overview").dataset.loading;

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  it("badges news from either source and says how many have it", () => {
    expect(show("/dashboards?ff=viirs")).toEqual({
      "Dashboard both": ["new", "2"],
      "Dashboard fires": ["new", "1"],
      "Dashboard integrated": ["new", "1"],
      "Dashboard neither": ["none", "0"],
    });
    expect(useDashboardFireAlertsSummary).toHaveBeenLastCalledWith(
      expect.any(Array),
      true
    );
  });

  it("shows integrated news while fires are still loading", () => {
    const badges = show("/dashboards?ff=viirs", undefined, {
      isLoading: true,
    });

    expect(badges["Dashboard integrated"][0]).toBe("new");
    expect(badges["Dashboard neither"][0]).toBe("loading");
    expect(overviewLoading()).toBe("false");
  });

  it("shows fires news when integrated alerts failed", () => {
    const badges = show("/dashboards?ff=viirs", {});

    expect(badges["Dashboard fires"]).toEqual(["new", "1"]);
    expect(badges["Dashboard integrated"][0]).toBe("none");
  });

  it("does not report zero while the other source is loading", () => {
    show(
      "/dashboards?ff=viirs",
      { data: { ...integratedData, newAlertAreaHa: {} } },
      { isLoading: true }
    );

    expect(overviewLoading()).toBe("true");
  });

  it("asks for no fires and names no sources with the flag off", () => {
    const badges = show("/dashboards", undefined, {});

    expect(badges["Dashboard both"]).toEqual(["new", undefined]);
    expect(useDashboardFireAlertsSummary).toHaveBeenLastCalledWith(
      expect.any(Array),
      false
    );
  });
});
