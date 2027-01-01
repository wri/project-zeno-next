// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The chatStore import chain reaches the Chakra toaster (.tsx) — stub it so the
// test environment can parse the module boundary.
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

// Keep the dashboard detail off the network (the cache is seeded) and spy on
// the widget writes.
vi.mock("../../api/dashboards", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDashboard: vi.fn(() => new Promise(() => {})),
  addTextWidget: vi.fn().mockResolvedValue(undefined),
  addInsightWidget: vi.fn().mockResolvedValue(undefined),
  addSection: vi.fn(),
}));

import {
  addInsightWidget,
  addSection,
  addTextWidget,
  getDashboard,
} from "../../api/dashboards";
import { toaster } from "@/src/shared/ui/toaster";
import {
  CURATED_SUGGESTED_MODULES,
  SUGGESTED_PROMPT_MODULES,
  SUMMARISE_DASHBOARD_MODULE,
} from "../../lib/suggested-modules";
import { usePendingInsightWidgetsStore } from "../../model/pending-insight-widgets-store";
import { dashboardKeys } from "../dashboardQueries";
import DashboardSuggestedModules from "../DashboardSuggestedModules";
import type { Dashboard, DashboardWidget } from "../../api/schemas";
import {
  AnalysisJobFailedError,
  curatedCatalogue,
  type AnalysisResult,
  type AnalysisService,
} from "@/src/features/analysis";
import type { Chart } from "@/src/entities/insight";
import { useAuthStore } from "@/src/entities/session";
import useChatStore from "@/app/store/chatStore";
import useViewContextStore from "@/app/store/viewContextStore";
import { i18n } from "@/src/shared/lib/i18n";

const sendSpy = vi.fn().mockResolvedValue({ isNew: false, id: "t1" });

const dashboard: Dashboard = {
  id: "d1",
  user_id: "u1",
  name: "Pará forest watch",
  description: null,
  is_public: false,
  eligible_for_subscription: false,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  aois: [
    {
      id: "a1",
      position: 0,
      source: "gadm",
      src_id: "BRA.14_1",
      subtype: "state-province",
      name: "Pará",
    },
  ],
  sections: [],
  widgets: [],
};

const curatedTclWidget: DashboardWidget = {
  id: "w-tcl",
  position: 0,
  widget_type: "insight",
  insight_id: "ins-existing",
  config: {},
  created_at: "2026-07-01T00:00:00Z",
  insight: {
    id: "ins-existing",
    insight_text: "",
    codeact_parts: [],
    charts: [
      {
        id: "c-x",
        position: 0,
        title: "Annual tree cover loss",
        chart_type: "bar",
        x_axis: "year",
        y_axis: "loss_ha",
        series_fields: null,
        chart_data: [],
        dataset_id: 4,
      },
    ],
  },
};

const chart: Chart = {
  id: "c-1",
  position: 0,
  title: "Annual tree cover loss",
  type: "bar",
  xAxis: "year",
  yAxis: "loss_ha",
  colorField: "",
  stackField: "",
  groupField: "",
  seriesFields: [],
  data: [{ year: 2020, loss_ha: 5 }],
};

const RESULT: AnalysisResult = {
  id: "ins-1",
  createdAt: "",
  charts: [chart],
  analysisInputs: { recorded: false },
};
const TCL_LABEL = "Tree cover loss analysis";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeService(impl: AnalysisService["run"]): AnalysisService {
  return { run: vi.fn(impl) };
}

const idleService = () => fakeService(() => Promise.resolve(RESULT));

const renderModules = ({
  seed = dashboard,
  service = idleService(),
}: { seed?: Dashboard; service?: AnalysisService } = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(dashboardKeys.detail(seed.id), seed);
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ChakraProvider value={defaultSystem}>
          <DashboardSuggestedModules dashboard={seed} service={service} />
        </ChakraProvider>
      </QueryClientProvider>
    ),
  };
};

/**
 * The curated tiles the row actually renders here: `CURATED_SUGGESTED_MODULES`
 * minus the ones whose catalogue entry is gated (LGMS, behind `?ff=net-flux`
 * and administrative areas only). Tests that opt into a flag say so.
 */
const OFFERED_CURATED_MODULES = CURATED_SUGGESTED_MODULES.filter((m) =>
  curatedCatalogue().some((spec) => spec.datasetId === m.datasetId)
);

/** Point `useEnabledFlags` (which reads the URL) at a set of flags. */
const setFlags = (...flags: string[]) =>
  window.history.replaceState(
    {},
    "",
    flags.length ? `/?ff=${flags.join(",")}` : "/"
  );

const tile = (name: string) => screen.getByRole("button", { name });
const pendingEntries = () => usePendingInsightWidgetsStore.getState().entries;

describe("DashboardSuggestedModules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePendingInsightWidgetsStore.getState().reset();
    useChatStore.setState({ sendMessage: sendSpy, isLoading: false });
    useAuthStore.setState({ usedPrompts: 0, totalPrompts: 10, userId: "u1" });
    useViewContextStore
      .getState()
      .setViewContext({ page: "dashboard", dashboard_id: "d1" });
    setFlags();
  });

  it("lists the curated tiles first, in suite order, then the prompt tiles, then the neutral cards", () => {
    renderModules();

    const names = screen.getAllByRole("button").map((b) => b.textContent ?? "");
    const expectedStart = [
      ...OFFERED_CURATED_MODULES.map((m) => i18n.t(m.labelKey)),
      ...SUGGESTED_PROMPT_MODULES.map((m) => i18n.t(m.labelKey)),
      "Summarize this dashboard",
      "Add a text block",
      "Create new section",
    ];
    expect(names).toHaveLength(expectedStart.length);
    expectedStart.forEach((label, i) => expect(names[i]).toContain(label));
    // Every curated tile carries the SOURCE DATA badge.
    expect(screen.getAllByText("SOURCE DATA")).toHaveLength(
      OFFERED_CURATED_MODULES.length
    );
  });

  it("puts the neutral cards on their own row under the lime ones", () => {
    renderModules();

    const neutralRow = tile("Add a text block").parentElement!;
    expect(
      Array.from(neutralRow.children).map((c) => c.getAttribute("aria-label"))
    ).toEqual([
      "Summarize this dashboard",
      "Add a text block",
      "Create new section",
    ]);
    expect(neutralRow).not.toBe(
      tile(i18n.t(SUGGESTED_PROMPT_MODULES[0].labelKey)).parentElement
    );
  });

  describe("the LGMS tile", () => {
    const LABEL = "Land GHG net flux";
    const kbaDashboard: Dashboard = {
      ...dashboard,
      aois: [
        {
          id: "a1",
          position: 0,
          source: "kba",
          src_id: "18325",
          subtype: "key-biodiversity-area",
          name: "Serra dos Órgãos",
        },
      ],
    };

    it("is hidden until ?ff=net-flux is set", () => {
      renderModules();
      expect(screen.queryByRole("button", { name: LABEL })).toBeNull();
    });

    it("appears for an administrative area once the flag is set", () => {
      setFlags("net-flux");
      renderModules();
      expect(tile(LABEL)).toBeTruthy();
    });

    it("stays hidden for an area LGMS does not cover, flag or not", () => {
      setFlags("net-flux");
      renderModules({ seed: kbaDashboard });
      expect(screen.queryByRole("button", { name: LABEL })).toBeNull();
      // The tiles offered for a KBA are unaffected by the flag (tree cover
      // gain is withheld by area, like LGMS).
      expect(screen.getAllByText("SOURCE DATA")).toHaveLength(
        CURATED_SUGGESTED_MODULES.filter((m) =>
          curatedCatalogue({ aoiSource: "kba" }).some(
            (spec) => spec.datasetId === m.datasetId
          )
        ).length
      );
    });

    it("runs the curated LGMS analysis for the dashboard's area", async () => {
      setFlags("net-flux");
      const service = fakeService(() =>
        Promise.resolve({ ...RESULT, id: "ins-lgms" })
      );
      renderModules({ service });

      fireEvent.click(tile(LABEL));

      await waitFor(() => expect(service.run).toHaveBeenCalled());
      expect(service.run).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: { id: 12, name: "Land GHG Monitoring System (LGMS)" },
          area: expect.objectContaining({ srcId: "BRA.14_1" }),
        })
      );
    });
  });

  it("sends each prompt card's canned prompt as a chat message", () => {
    renderModules();

    for (const card of SUGGESTED_PROMPT_MODULES) {
      fireEvent.click(tile(i18n.t(card.labelKey)));
    }

    expect(sendSpy).toHaveBeenCalledTimes(SUGGESTED_PROMPT_MODULES.length);
    for (const card of SUGGESTED_PROMPT_MODULES) {
      expect(sendSpy).toHaveBeenCalledWith(i18n.t(card.promptKey));
    }
  });

  it("a curated tile runs the analysis for the dashboard's area, then adds it", async () => {
    const d = deferred<AnalysisResult>();
    const service = fakeService(() => d.promise);
    vi.mocked(getDashboard).mockResolvedValueOnce(dashboard);
    renderModules({ service });

    fireEvent.click(tile(TCL_LABEL));

    await waitFor(() => expect(pendingEntries()).toHaveLength(1));
    expect(pendingEntries()[0]).toMatchObject({
      key: "d1:4",
      title: "Tree cover loss in Pará",
      chartCountHint: 2,
    });
    expect(service.run).toHaveBeenCalledWith(
      expect.objectContaining({
        area: {
          name: "Pará",
          source: "gadm",
          srcId: "BRA.14_1",
          subtype: "state-province",
        },
        dataset: { id: 4, name: "Tree cover loss" },
      })
    );
    // Running: inert, captioned, no prompt sent.
    const running = tile(TCL_LABEL);
    expect(running.textContent).toContain("Running...");
    expect(running.getAttribute("aria-disabled")).toBe("true");
    expect(sendSpy).not.toHaveBeenCalled();

    d.resolve(RESULT);

    await waitFor(() =>
      expect(addInsightWidget).toHaveBeenCalledWith("d1", "ins-1", undefined)
    );
    await waitFor(() => expect(pendingEntries()).toEqual([]));
    expect(toaster.create).not.toHaveBeenCalled();
  });

  it("shows a curated analysis already on the dashboard as inert 'On dashboard'", () => {
    const service = idleService();
    renderModules({
      seed: { ...dashboard, widgets: [curatedTclWidget] },
      service,
    });

    const onDashboard = tile(TCL_LABEL);
    expect(onDashboard.textContent).toContain("On dashboard");
    expect(onDashboard.getAttribute("aria-disabled")).toBe("true");

    fireEvent.click(onDashboard);
    expect(service.run).not.toHaveBeenCalled();
    // The other curated tiles are unaffected.
    expect(screen.getAllByText("SOURCE DATA")).toHaveLength(
      OFFERED_CURATED_MODULES.length - 1
    );
  });

  it("toasts the card copy when the curated job fails, and frees the tile", async () => {
    const service = fakeService(() =>
      Promise.reject(new AnalysisJobFailedError("job-1"))
    );
    renderModules({ service });

    fireEvent.click(tile(TCL_LABEL));

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Not available for this area right now",
          type: "warning",
        })
      )
    );
    expect(addInsightWidget).not.toHaveBeenCalled();
    await waitFor(() => expect(pendingEntries()).toEqual([]));
    expect(tile(TCL_LABEL).getAttribute("aria-disabled")).not.toBe("true");
  });

  it("runs a curated tile even while a chat turn streams (no chat round-trip)", async () => {
    useChatStore.setState({ isLoading: true });
    const service = idleService();
    renderModules({ service });

    fireEvent.click(tile(TCL_LABEL));

    await waitFor(() => expect(service.run).toHaveBeenCalledTimes(1));
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("renders curated tiles inert when the dashboard has no area", () => {
    const service = idleService();
    renderModules({ seed: { ...dashboard, aois: [] }, service });

    const tcl = tile(TCL_LABEL);
    expect(tcl.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(tcl);
    expect(service.run).not.toHaveBeenCalled();
  });

  it("adds a blank text widget on 'Add a text block' for the owner", async () => {
    renderModules();

    fireEvent.click(tile("Add a text block"));

    await waitFor(() => expect(addTextWidget).toHaveBeenCalledWith("d1"));
  });

  it("surfaces an error toast when adding the text widget fails", async () => {
    vi.mocked(addTextWidget).mockRejectedValueOnce(
      new Error("config.text: field required")
    );
    // The mutation's per-call onError fires after its onSettled refetch has
    // landed, and the curated tiles keep a detail observer alive, so let the
    // (otherwise hanging) refetch resolve.
    vi.mocked(getDashboard).mockResolvedValueOnce(dashboard);
    renderModules();

    fireEvent.click(tile("Add a text block"));

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't add text block",
          description: "config.text: field required",
          type: "error",
        })
      )
    );
  });

  it("won't send a prompt while a chat turn is still streaming", () => {
    useChatStore.setState({ isLoading: true });
    renderModules();

    for (const card of [
      ...SUGGESTED_PROMPT_MODULES,
      SUMMARISE_DASHBOARD_MODULE,
    ]) {
      fireEvent.click(tile(i18n.t(card.labelKey)));
    }

    // A concurrent send clears the in-flight turn's tool steps and overwrites
    // its abort controller, orphaning the running request.
    expect(sendSpy).not.toHaveBeenCalled();
    expect(
      tile(i18n.t(SUGGESTED_PROMPT_MODULES[0].labelKey)).getAttribute(
        "aria-disabled"
      )
    ).toBe("true");
  });

  it("won't send a prompt once the prompt quota is spent", () => {
    useAuthStore.setState({ usedPrompts: 10, totalPrompts: 10 });
    renderModules();

    fireEvent.click(tile(i18n.t(SUGGESTED_PROMPT_MODULES[0].labelKey)));
    fireEvent.click(tile(i18n.t(SUMMARISE_DASHBOARD_MODULE.labelKey)));

    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("still allows adding a text block while a chat turn streams", () => {
    // The note is a direct POST, not a chat round-trip, so the chat gates
    // don't apply to it.
    useChatStore.setState({ isLoading: true });
    renderModules();

    fireEvent.click(tile("Add a text block"));

    return waitFor(() => expect(addTextWidget).toHaveBeenCalledWith("d1"));
  });

  it("sends the summary prompt on 'Summarize this dashboard'", () => {
    renderModules();

    fireEvent.click(tile("Summarize this dashboard"));

    expect(sendSpy).toHaveBeenCalledWith(
      i18n.t(SUMMARISE_DASHBOARD_MODULE.promptKey)
    );
  });

  describe("'Create new section'", () => {
    const withSection: Dashboard = {
      ...dashboard,
      sections: [
        {
          id: "s-new",
          title: "New section",
          description: null,
          position: 0,
          template: null,
          created_at: "2026-07-01T00:00:00Z",
        },
      ],
    };

    it("creates an empty 'New section' and puts it in the cache without a refetch", async () => {
      vi.mocked(addSection).mockResolvedValueOnce(withSection);
      const { queryClient } = renderModules();

      fireEvent.click(tile("Create new section"));

      await waitFor(() =>
        expect(
          queryClient.getQueryData<Dashboard>(dashboardKeys.detail("d1"))
            ?.sections
        ).toEqual(withSection.sections)
      );
      expect(addSection).toHaveBeenCalledWith("d1", "New section");
      expect(getDashboard).not.toHaveBeenCalled();
      expect(toaster.create).not.toHaveBeenCalled();
    });

    it("is inert while the section is being created", async () => {
      vi.mocked(addSection).mockReturnValueOnce(new Promise(() => {}));
      renderModules();

      fireEvent.click(tile("Create new section"));
      await waitFor(() =>
        expect(tile("Create new section").getAttribute("aria-disabled")).toBe(
          "true"
        )
      );
      fireEvent.click(tile("Create new section"));

      expect(addSection).toHaveBeenCalledTimes(1);
    });

    it("toasts the backend's reason when the create fails", async () => {
      vi.mocked(addSection).mockRejectedValueOnce(
        new Error("Dashboard not found")
      );
      renderModules();

      fireEvent.click(tile("Create new section"));

      await waitFor(() =>
        expect(toaster.create).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Couldn't create a section",
            description: "Dashboard not found",
            type: "error",
          })
        )
      );
    });

    it("works while a chat turn streams (no chat round-trip)", async () => {
      useChatStore.setState({ isLoading: true });
      vi.mocked(addSection).mockResolvedValueOnce(withSection);
      renderModules();

      fireEvent.click(tile("Create new section"));

      await waitFor(() => expect(addSection).toHaveBeenCalled());
    });
  });
});
