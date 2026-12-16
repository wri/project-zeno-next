import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({
  apiFetch: vi.fn(),
}));

// error-handler pulls in the Chakra toaster (.tsx/JSX), which the node test
// environment can't transform. We only care about message state here, not toasts.
vi.mock("@/src/shared/lib/notify/error-handler", () => ({
  showApiError: vi.fn(),
  showError: vi.fn(),
  showServiceUnavailableError: vi.fn(),
}));

// The store import chain also reaches the Chakra toaster (.tsx) directly — stub
// the module boundary so node can parse it.
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import useChatStore from "../chatStore";
import useViewContextStore from "../viewContextStore";
import useAuthStore from "../authStore";
import useAgentProfileStore from "../agentProfileStore";
import useMapStore from "../mapStore";
import { findRegistryEntry } from "../layerManagerSlice";
import useInsightStore from "../insightStore";
import { apiFetch } from "@/src/shared/api/api-client";
import { queryClient } from "@/src/shared/api/query-client";
import { dashboardKeys } from "@/src/features/dashboards/api/query-keys";
import { agentTextLine, humanLine, ndjsonResponse } from "./stream-fixtures";
import {
  deriveContext,
  UNKNOWN_CONTEXT_KEY,
  unknownContextKeys,
} from "@/app/utils/messageContext";
import type {
  AnalyseSuggestion,
  Nudge,
  ViewAnalysisSuggestion,
} from "@/src/entities/chat";

// Error that mimics a fetch/stream abort: `name === "AbortError"` is what
// chatStore.sendMessage keys off of to take its abort branch.
function abortError(): Error {
  const err = new Error("The operation was aborted");
  err.name = "AbortError";
  return err;
}

// A Response-like object whose reader stays pending until the request's
// AbortSignal fires, then rejects with an AbortError — i.e. exactly how a real
// streaming fetch behaves when the AbortController is triggered mid-stream.
function makeAbortableResponse(signal: AbortSignal): Response {
  const reader = {
    read: () =>
      new Promise((_resolve, reject) => {
        if (signal.aborted) {
          reject(abortError());
          return;
        }
        signal.addEventListener("abort", () => reject(abortError()), {
          once: true,
        });
      }),
    releaseLock: () => {},
    cancel: () => Promise.resolve(),
  };

  return {
    ok: true,
    headers: new Headers(),
    body: { getReader: () => reader },
  } as unknown as Response;
}

describe("chatStore cancellation", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("cancelRequest", () => {
    it("aborts the stored controller and clears it from state", () => {
      const controller = new AbortController();
      useChatStore.setState({ abortController: controller });

      useChatStore.getState().cancelRequest();

      expect(controller.signal.aborted).toBe(true);
      expect(useChatStore.getState().abortController).toBeNull();
    });

    it("is a safe no-op when there is no in-flight request", () => {
      expect(useChatStore.getState().abortController).toBeNull();
      expect(() => useChatStore.getState().cancelRequest()).not.toThrow();
      expect(useChatStore.getState().abortController).toBeNull();
    });
  });

  describe("sendMessage abort handling", () => {
    it("renders a neutral 'stopped' message (not an error) on user cancel", async () => {
      vi.mocked(apiFetch).mockImplementation((_path, init) =>
        Promise.resolve(makeAbortableResponse(init!.signal as AbortSignal))
      );

      const promise = useChatStore.getState().sendMessage("hello");
      // sendMessage runs synchronously up to the first await, so the controller
      // is already in state here. cancelRequest() nulls it *before* aborting,
      // which is how the catch block detects a user cancel vs. a timeout.
      useChatStore.getState().cancelRequest();
      await promise;

      const messages = useChatStore.getState().messages;
      expect(messages.some((m) => m.type === "stopped")).toBe(true);
      expect(messages.some((m) => m.type === "error")).toBe(false);
      expect(useChatStore.getState().isLoading).toBe(false);
      expect(useChatStore.getState().abortController).toBeNull();
    });

    it("renders an error message when the abort comes from the timeout", async () => {
      vi.mocked(apiFetch).mockImplementation((_path, init) =>
        Promise.resolve(makeAbortableResponse(init!.signal as AbortSignal))
      );

      const promise = useChatStore.getState().sendMessage("hello");
      // Simulate the client-timeout path: it aborts the controller directly
      // without nulling state, so the catch block sees abortController !== null.
      useChatStore.getState().abortController?.abort();
      await promise;

      const messages = useChatStore.getState().messages;
      expect(messages.some((m) => m.type === "error")).toBe(true);
      expect(messages.some((m) => m.type === "stopped")).toBe(false);
      expect(useChatStore.getState().isLoading).toBe(false);
    });
  });
});

describe("chatStore view_context", () => {
  beforeEach(() => {
    // reset() also clears insightStore.
    useChatStore.getState().reset();
    useViewContextStore.setState({ viewContext: null });
    vi.mocked(apiFetch).mockReset();
    // A failed response ends sendMessage on its error path immediately; the
    // request body we assert on has already been built by then.
    vi.mocked(apiFetch).mockResolvedValue({
      ok: false,
      status: 500,
      headers: new Headers(),
    } as unknown as Response);
  });

  afterEach(() => {
    useViewContextStore.setState({ viewContext: null });
    // Runs even when an assertion fails, so a fake map never leaks into later
    // describes.
    useMapStore.setState({ mapRef: null });
    vi.clearAllMocks();
  });

  const sentBody = (): Record<string, unknown> => {
    const init = vi.mocked(apiFetch).mock.calls[0]?.[1];
    return JSON.parse((init?.body as string) ?? "{}");
  };

  it("includes view_context in the POST body when a surface is registered", async () => {
    useViewContextStore.getState().setViewContext({
      page: "dashboard",
      dashboard_id: "5c9f7dd8-0000-0000-0000-000000000000",
      dashboard_name: "Paraná",
    });

    await useChatStore.getState().sendMessage("refine this dashboard");

    expect(sentBody().view_context).toEqual({
      page: "dashboard",
      dashboard_id: "5c9f7dd8-0000-0000-0000-000000000000",
      dashboard_name: "Paraná",
    });
  });

  it("omits view_context when no surface has registered", async () => {
    await useChatStore.getState().sendMessage("hello");

    expect(sentBody()).not.toHaveProperty("view_context");
  });

  it("enriches the map surface with live viewport + visible and focused insights", async () => {
    useViewContextStore.getState().setViewContext({ page: "map" });
    useInsightStore.getState().addInsights([
      {
        type: "bar",
        title: "t",
        description: "d",
        data: [],
        xAxis: "x",
        yAxis: "y",
        id: "i1-chart-0",
        insightId: "i1",
        chartPosition: 0,
      },
    ]);
    useInsightStore.getState().setFocusedWidgetId("i1-chart-0");
    useMapStore.setState({
      mapRef: {
        getMap: () => ({
          getBounds: () => ({
            getWest: () => -73.9876,
            getSouth: () => 40.7661,
            getEast: () => -73.9397,
            getNorth: () => 40.8002,
          }),
          getZoom: () => 5,
        }),
      } as unknown as ReturnType<typeof useMapStore.getState>["mapRef"],
    });

    await useChatStore.getState().sendMessage("what's in this chart?");

    expect(sentBody().view_context).toEqual({
      page: "map",
      viewport: { bbox: [-73.9876, 40.7661, -73.9397, 40.8002], zoom: 5 },
      visible_insights: ["i1"],
      focused_insight: { id: "i1", chart_position: 0 },
    });
  });
});

describe("chatStore ff (agent profile default)", () => {
  const sentBody = (): Record<string, unknown> => {
    const init = vi.mocked(apiFetch).mock.calls[0]?.[1];
    return JSON.parse((init?.body as string) ?? "{}");
  };

  beforeEach(() => {
    useChatStore.getState().reset();
    useViewContextStore.setState({ viewContext: null });
    useAuthStore.setState({ userType: null });
    useAgentProfileStore.setState({ agentProfile: null });
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({
      ok: false,
      status: 500,
      headers: new Headers(),
    } as unknown as Response);
  });

  afterEach(() => {
    useViewContextStore.setState({ viewContext: null });
    useAuthStore.setState({ userType: null });
    useAgentProfileStore.setState({ agentProfile: null });
    vi.clearAllMocks();
  });

  it("defaults ff to experimental for a privileged user", async () => {
    useAuthStore.setState({ userType: "admin" });

    await useChatStore.getState().sendMessage("hi");

    expect(sentBody().ff).toBe("experimental");
  });

  it("omits ff for a non-privileged user", async () => {
    useAuthStore.setState({ userType: "regular" });

    await useChatStore.getState().sendMessage("hi");

    expect(sentBody()).not.toHaveProperty("ff");
  });

  it("defaults to experimental on a dashboard surface too", async () => {
    useAuthStore.setState({ userType: "admin" });
    useViewContextStore.getState().setViewContext({
      page: "dashboard",
      dashboard_id: "5c9f7dd8-0000-0000-0000-000000000000",
    });

    await useChatStore.getState().sendMessage("hi");

    expect(sentBody().ff).toBe("experimental");
  });
});

// A Response-like object that streams the given NDJSON lines in one chunk,
// then reports the stream as done — the happy-path counterpart of
// makeAbortableResponse.
function makeNdjsonResponse(lines: string[]): Response {
  const encoder = new TextEncoder();
  let sent = false;
  const reader = {
    read: () => {
      if (sent) {
        return Promise.resolve({ value: undefined, done: true });
      }
      sent = true;
      return Promise.resolve({
        value: encoder.encode(lines.join("\n") + "\n"),
        done: false,
      });
    },
    releaseLock: () => {},
    cancel: () => Promise.resolve(),
  };
  return {
    ok: true,
    headers: new Headers(),
    body: { getReader: () => reader },
  } as unknown as Response;
}

// One NDJSON line as the backend packs it: an error-status ToolMessage from
// the tools node. `name === null` mimics the backend's generic tool-error
// funnel, which builds ToolMessages without a name.
function errorToolLine(name: string | null, content: string): string {
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-21T00:00:00.000Z",
    update: JSON.stringify({
      messages: [
        {
          lc: 1,
          type: "constructor",
          id: ["langchain", "schema", "messages", "ToolMessage"],
          kwargs: {
            content,
            type: "tool",
            ...(name ? { name } : {}),
            id: "msg-1",
            tool_call_id: "tc-1",
            status: "error",
          },
        },
      ],
    }),
  });
}

describe("chatStore recoverable tool errors", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    useChatStore.getState().clearToolSteps();
    vi.mocked(apiFetch).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const warnings = () =>
    useChatStore.getState().messages.filter((m) => m.type === "warning");

  it("renders a warning for an error from a known pipeline tool", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      makeNdjsonResponse([
        errorToolLine("generate_insights", "Failed to generate chart data."),
      ])
    );

    await useChatStore.getState().sendMessage("hello");

    expect(warnings()).toHaveLength(1);
    expect(warnings()[0].message).toBe(
      "Unable to generate a chart. Please try again."
    );
  });

  it("suppresses the warning for agent-guidance errors from tools outside the display map", async () => {
    // create_dashboard returns status=error as instructions to the agent
    // ("ask the user which area") — not a user-facing failure.
    vi.mocked(apiFetch).mockResolvedValue(
      makeNdjsonResponse([
        errorToolLine(
          "create_dashboard",
          "The current selection spans 2 areas. Ask the user which one."
        ),
      ])
    );

    await useChatStore.getState().sendMessage("hello");

    expect(warnings()).toHaveLength(0);
  });

  it("keeps the failed step in the reasoning timeline, marked as an error", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      makeNdjsonResponse([
        errorToolLine(
          "create_dashboard",
          "The current selection spans 2 areas. Ask the user which one."
        ),
      ])
    );

    await useChatStore.getState().sendMessage("hello");

    const step = useChatStore
      .getState()
      .toolSteps.find((s) => s.name === "create_dashboard");
    expect(step).toBeDefined();
    expect(step?.status).toBe("error");
  });

  it("stays silent for a nameless error from the backend's generic tool-error funnel", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      makeNdjsonResponse([
        errorToolLine(null, "Tool 'x' failed unexpectedly (KeyError)."),
      ])
    );

    await useChatStore.getState().sendMessage("hello");

    expect(warnings()).toHaveLength(0);
    expect(useChatStore.getState().toolSteps).toHaveLength(0);
  });
});

const suggestion = (areaName: string): AnalyseSuggestion => ({
  areaName,
  datasetId: 4,
  datasetName: "Tree cover loss",
});

const analyseNudges = () =>
  useChatStore.getState().messages.filter((m) => m.type === "analyse-nudge");

const viewSuggestion = (areaName: string): ViewAnalysisSuggestion => ({
  area: { name: areaName, source: "gadm", srcId: "BRA.14_1", subtype: "adm1" },
  datasetId: 4,
  datasetName: "Tree cover loss",
  startDate: "2001-01-01",
  endDate: "2025-12-31",
});

const viewAnalysisNudges = () =>
  useChatStore
    .getState()
    .messages.filter((m) => m.type === "view-analysis-nudge");

const createDashboardNudges = () =>
  useChatStore
    .getState()
    .messages.filter((m) => m.type === "create-dashboard-nudge");

const createDashboardSuggestion = (areaName: string, srcId: string) => ({
  areaName,
  source: "gadm",
  srcId,
  subtype: "state-province",
  datasetId: 4,
  datasetName: "Tree cover loss",
  startDate: "2001-01-01",
  endDate: "2025-12-31",
});

describe("chatStore.upsertCreateDashboardNudge", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("appends a create-dashboard-nudge message carrying the suggestion", () => {
    const suggestion = createDashboardSuggestion("Pará, Brazil", "BRA.14_1");
    useChatStore.getState().upsertCreateDashboardNudge(suggestion);

    const nudges = createDashboardNudges();
    expect(nudges).toHaveLength(1);
    expect(nudges[0].createDashboardSuggestion).toEqual(suggestion);
    expect(useChatStore.getState().messages.at(-1)?.type).toBe(
      "create-dashboard-nudge"
    );
  });

  it("replaces any previous create-dashboard nudge", () => {
    useChatStore
      .getState()
      .upsertCreateDashboardNudge(
        createDashboardSuggestion("Pará, Brazil", "BRA.14_1")
      );
    useChatStore
      .getState()
      .upsertCreateDashboardNudge(
        createDashboardSuggestion("Acre, Brazil", "BRA.1_1")
      );

    const nudges = createDashboardNudges();
    expect(nudges).toHaveLength(1);
    expect(nudges[0].createDashboardSuggestion?.areaName).toBe("Acre, Brazil");
  });

  it("is cleared by reset() along with the rest of the thread", () => {
    useChatStore
      .getState()
      .upsertCreateDashboardNudge(
        createDashboardSuggestion("Pará, Brazil", "BRA.14_1")
      );
    useChatStore.getState().reset();
    expect(createDashboardNudges()).toHaveLength(0);
  });
});

describe("chatStore.addDashboardCard", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  const cards = () =>
    useChatStore.getState().messages.filter((m) => m.type === "dashboard-card");

  // reset() seeds the welcome message, so the pair under test is at the tail.
  const lastPair = () => useChatStore.getState().messages.slice(-2);

  it("appends an assistant line naming the dashboard, then the card", () => {
    useChatStore.getState().addDashboardCard("dash-1", "Pará, Brazil");

    const [assistant, card] = lastPair();
    expect(assistant.type).toBe("assistant");
    expect(assistant.message).toContain('"Pará, Brazil" dashboard');
    expect(card.type).toBe("dashboard-card");
    expect(card.dashboardId).toBe("dash-1");
    expect(card.dashboardName).toBe("Pará, Brazil");
  });

  it("falls back to unnamed wording when the dashboard has no name yet", () => {
    useChatStore.getState().addDashboardCard("dash-1");

    const [assistant, card] = lastPair();
    expect(assistant.message).toBe(
      "I've created a dashboard for you. Open the card below to view it — I can keep adding insights to it as we explore."
    );
    expect(card.dashboardName).toBeUndefined();
  });

  it("gives each message a distinct id", () => {
    useChatStore.getState().addDashboardCard("dash-1", "Pará, Brazil");

    const [assistant, card] = lastPair();
    expect(assistant.id).not.toBe(card.id);
  });

  it("surfaces a second card for a second manual create", () => {
    useChatStore.getState().addDashboardCard("dash-1", "Pará, Brazil");
    useChatStore.getState().addDashboardCard("dash-2", "Acre, Brazil");

    expect(cards().map((c) => c.dashboardId)).toEqual(["dash-1", "dash-2"]);
  });

  it("is cleared by reset()", () => {
    useChatStore.getState().addDashboardCard("dash-1", "Pará, Brazil");
    useChatStore.getState().reset();
    expect(cards()).toHaveLength(0);
  });
});

describe("chatStore.upsertViewAnalysisNudge", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("appends a view-analysis-nudge message carrying the suggestion", () => {
    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Pará, Brazil"));

    const nudges = viewAnalysisNudges();
    expect(nudges).toHaveLength(1);
    expect(nudges[0].viewAnalysisSuggestion?.area.name).toBe("Pará, Brazil");
    expect(useChatStore.getState().messages.at(-1)?.type).toBe(
      "view-analysis-nudge"
    );
  });

  it("replaces the pending nudge but preserves accepted ones", () => {
    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Pará, Brazil"));
    const accepted = viewAnalysisNudges()[0];
    useChatStore.getState().acceptViewAnalysisNudge(accepted.id);

    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Acre, Brazil"));
    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Amazonas, Brazil"));

    const nudges = viewAnalysisNudges();
    expect(nudges).toHaveLength(2);
    expect(nudges[0].viewAnalysisSuggestion).toMatchObject({
      datasetId: 4,
      accepted: true,
    });
    expect(nudges[0].viewAnalysisSuggestion?.area.name).toBe("Pará, Brazil");
    expect(nudges[1].viewAnalysisSuggestion?.area.name).toBe(
      "Amazonas, Brazil"
    );
    expect(nudges[1].viewAnalysisSuggestion?.accepted).toBeUndefined();
  });

  it("is cleared by reset() along with the rest of the thread", () => {
    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Pará, Brazil"));
    useChatStore.getState().reset();
    expect(viewAnalysisNudges()).toHaveLength(0);
  });
});

describe("chatStore.acceptViewAnalysisNudge", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("marks the targeted nudge as accepted", () => {
    useChatStore
      .getState()
      .upsertViewAnalysisNudge(viewSuggestion("Pará, Brazil"));
    const nudge = viewAnalysisNudges()[0];

    useChatStore.getState().acceptViewAnalysisNudge(nudge.id);

    expect(viewAnalysisNudges()[0].viewAnalysisSuggestion?.accepted).toBe(true);
  });
});

describe("chatStore.upsertAnalyseNudge", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("appends an analyse-nudge message carrying the suggestion", () => {
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));

    const nudges = analyseNudges();
    expect(nudges).toHaveLength(1);
    expect(nudges[0].analyseSuggestion?.areaName).toBe("Pará, Brazil");
    expect(useChatStore.getState().messages.at(-1)?.type).toBe("analyse-nudge");
  });

  it("replaces a previous nudge instead of stacking, preserving other messages", () => {
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));
    useChatStore
      .getState()
      .addMessage({ type: "assistant", message: "Narrative" });
    useChatStore.getState().upsertAnalyseNudge(suggestion("Acre, Brazil"));

    const nudges = analyseNudges();
    expect(nudges).toHaveLength(1);
    expect(nudges[0].analyseSuggestion?.areaName).toBe("Acre, Brazil");
    expect(
      useChatStore
        .getState()
        .messages.some(
          (m) => m.type === "assistant" && m.message === "Narrative"
        )
    ).toBe(true);
  });

  it("is cleared by reset() along with the rest of the thread", () => {
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));
    useChatStore.getState().reset();
    expect(analyseNudges()).toHaveLength(0);
  });

  it("preserves accepted nudges and only replaces the pending one", () => {
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));
    const accepted = analyseNudges()[0];
    useChatStore.getState().acceptAnalyseNudge(accepted.id);

    useChatStore.getState().upsertAnalyseNudge(suggestion("Acre, Brazil"));
    useChatStore.getState().upsertAnalyseNudge(suggestion("Amazonas, Brazil"));

    const nudges = analyseNudges();
    expect(nudges).toHaveLength(2);
    expect(nudges[0].analyseSuggestion).toMatchObject({
      areaName: "Pará, Brazil",
      accepted: true,
    });
    expect(nudges[1].analyseSuggestion?.areaName).toBe("Amazonas, Brazil");
    expect(nudges[1].analyseSuggestion?.accepted).toBeUndefined();
  });
});

describe("chatStore.acceptAnalyseNudge", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("marks the targeted nudge as accepted", () => {
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));
    const nudge = analyseNudges()[0];

    useChatStore.getState().acceptAnalyseNudge(nudge.id);

    expect(analyseNudges()[0].analyseSuggestion?.accepted).toBe(true);
  });

  it("leaves other messages untouched", () => {
    useChatStore
      .getState()
      .addMessage({ type: "assistant", message: "Narrative" });
    useChatStore.getState().upsertAnalyseNudge(suggestion("Pará, Brazil"));

    useChatStore.getState().acceptAnalyseNudge("not-a-real-id");

    expect(analyseNudges()[0].analyseSuggestion?.accepted).toBeUndefined();
    expect(
      useChatStore
        .getState()
        .messages.some(
          (m) => m.type === "assistant" && m.message === "Narrative"
        )
    ).toBe(true);
  });
});

// --- dashboard_updated → dashboard-card emission -------------------------

/**
 * One NDJSON line as the backend streams it for a dashboard write: a tools
 * node whose ToolMessage carries the dashboard_updated signal (and, since the
 * backend started sending it, the dashboard's name) in response_metadata.
 */
function dashboardWriteLine(
  dashboardId: string,
  dashboardName?: string,
  tool = "create_dashboard"
): string {
  const update = {
    dashboard_id: dashboardId,
    messages: [
      {
        lc: 1,
        type: "constructor",
        id: ["x"],
        kwargs: {
          content: "ok",
          type: "tool",
          name: tool,
          id: `m-${dashboardId}-${tool}`,
          status: "success",
          response_metadata: {
            msg_type: "dashboard_updated",
            dashboard_id: dashboardId,
            ...(dashboardName ? { dashboard_name: dashboardName } : {}),
          },
        },
      },
    ],
  };
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-21T00:00:00.000Z",
    update: JSON.stringify(update),
  });
}

function dashboardCards() {
  return useChatStore
    .getState()
    .messages.filter((m) => m.type === "dashboard-card");
}

describe("dashboard_updated stream signal → dashboard-card message", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockReset();
  });

  it("surfaces a navigation card with the streamed id and name", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([dashboardWriteLine("dash-1", "Paraná")])
    );

    await useChatStore.getState().sendMessage("create a dashboard");

    expect(dashboardCards()).toHaveLength(1);
    expect(dashboardCards()[0]).toMatchObject({
      dashboardId: "dash-1",
      dashboardName: "Paraná",
    });
  });

  it("marks cached alerts summaries stale: the write may have added a chart", async () => {
    const summaryKey = dashboardKeys.alertsSummary(["dash-1"]);
    queryClient.setQueryData(summaryKey, {});
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        dashboardWriteLine("dash-1", "Paraná", "add_to_dashboard"),
      ])
    );

    await useChatStore.getState().sendMessage("add it to my dashboard");

    expect(queryClient.getQueryState(summaryKey)?.isInvalidated).toBe(true);
    queryClient.removeQueries({ queryKey: summaryKey });
  });

  it("announces a create with an assistant message ahead of the card", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([dashboardWriteLine("dash-1", "Paraná")])
    );

    await useChatStore.getState().sendMessage("create a dashboard");

    const messages = useChatStore.getState().messages;
    const noteIndex = messages.findIndex(
      (m) =>
        m.type === "assistant" &&
        m.message.includes('created the "Paraná" dashboard')
    );
    const cardIndex = messages.findIndex((m) => m.type === "dashboard-card");
    expect(noteIndex).toBeGreaterThan(-1);
    expect(cardIndex).toBe(noteIndex + 1);
  });

  it("uses the updated wording when the write is not a create", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        dashboardWriteLine("dash-1", "Paraná", "add_to_dashboard"),
      ])
    );

    await useChatStore.getState().sendMessage("add it to my dashboard");

    const note = useChatStore
      .getState()
      .messages.find(
        (m) =>
          m.type === "assistant" &&
          m.message.includes('updated the "Paraná" dashboard')
      );
    expect(note).toBeDefined();
  });

  it("emits one card per dashboard per turn across create + widget adds", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        dashboardWriteLine("dash-1", "Paraná"),
        dashboardWriteLine("dash-1", "Paraná", "add_to_dashboard"),
        dashboardWriteLine("dash-1", "Paraná", "add_map_widget"),
      ])
    );

    await useChatStore.getState().sendMessage("dashboard with widgets");

    expect(dashboardCards()).toHaveLength(1);
    // The synthetic announcement is deduped with its card — and since the
    // create streamed first, it keeps the "created" wording.
    const notes = useChatStore
      .getState()
      .messages.filter(
        (m) => m.type === "assistant" && m.message.includes("dashboard")
      );
    expect(notes).toHaveLength(1);
    expect(notes[0].message).toContain("created");
  });

  it("surfaces the card again when a later turn touches the same dashboard", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([dashboardWriteLine("dash-1", "Paraná")])
    );
    await useChatStore.getState().sendMessage("create a dashboard");

    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        dashboardWriteLine("dash-1", "Paraná", "add_to_dashboard"),
      ])
    );
    await useChatStore.getState().sendMessage("add the insight to it");

    expect(dashboardCards()).toHaveLength(2);
  });

  it("keeps the card (without a name) when the backend predates dashboard_name", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([dashboardWriteLine("dash-1")])
    );

    await useChatStore.getState().sendMessage("create a dashboard");

    expect(dashboardCards()).toHaveLength(1);
    expect(dashboardCards()[0].dashboardName).toBeUndefined();
  });
});

// --- pick_dataset stream signal → lastSentContext.dataset fold ------------

/**
 * One NDJSON line as the backend streams it for a resolved pick_dataset
 * turn: a tools node whose update carries the resolved `dataset` (a
 * DatasetSelectionResult, snake_case as the backend emits it).
 */
function pickDatasetLine(dataset: Record<string, unknown>): string {
  const update = {
    dataset,
    messages: [
      {
        lc: 1,
        type: "constructor",
        id: ["x"],
        kwargs: {
          content: "ok",
          type: "tool",
          name: "pick_dataset",
          id: "m-pick-dataset",
          response_metadata: {},
        },
      },
    ],
  };
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-30T00:00:00.000Z",
    update: JSON.stringify(update),
  });
}

describe("pick_dataset stream signal → lastSentContext.dataset fold", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    useViewContextStore.getState().setViewContext({ page: "map" });
    vi.mocked(apiFetch).mockReset();
  });

  it("folds a multi-layer dataset pick to the same key deriveContext would compute from the resulting map layers", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        pickDatasetLine({
          dataset_id: 12,
          dataset_name: "Land GHG Monitoring System (LGMS)",
          tile_url: "https://example.com/lulucf",
          layers: [
            { name: "lulucf", tile_url: "https://example.com/lulucf" },
            {
              name: "agriculture",
              tile_url: "https://example.com/agriculture",
            },
          ],
          reason: "test",
        }),
      ])
    );

    await useChatStore.getState().sendMessage("show LGMS");

    const foldedKey = useChatStore.getState().lastSentContext.dataset;
    const { keys } = deriveContext(useMapStore.getState().layers, [], null);

    expect(foldedKey).toBe(keys.dataset);
  });
});

// --- pick_aoi stream signal → area layer + lastSentContext.aoi fold -------

/** One NDJSON line for a resolved pick_aoi turn with a multi-area selection. */
function pickAoiSelectionLine(aoiSelection: {
  name: string;
  aois: Record<string, unknown>[];
}): string {
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-30T00:00:00.500Z",
    update: JSON.stringify({
      aoi_selection: aoiSelection,
      messages: [
        {
          lc: 1,
          type: "constructor",
          id: ["x"],
          kwargs: {
            content: `Selected ${aoiSelection.name}`,
            type: "tool",
            name: "pick_aoi",
            id: "m-pick-aoi",
            response_metadata: {},
          },
        },
      ],
    }),
  });
}

/** A one-square FeatureCollection, offset so each parcel's geometry differs. */
const square = (x: number) => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [x, 0],
            [x + 1, 0],
            [x + 1, 1],
            [x, 0],
          ],
        ],
      },
    },
  ],
});

const parcel = (srcId: string, extra: Record<string, unknown> = {}) => ({
  name: "Mining concession, IDN",
  source: "mining",
  src_id: srcId,
  subtype: "mining-concession",
  ...extra,
});

/** The ui_context of the nth POST /api/chat, or undefined when none was sent. */
const sentUiContext = (n: number) => {
  const chatCalls = vi
    .mocked(apiFetch)
    .mock.calls.filter(([path]) => path === "/api/chat");
  const body = JSON.parse(String(chatCalls[n][1]!.body));
  return body.ui_context as Record<string, unknown> | undefined;
};

describe("pick_aoi stream signal → area layer and lastSentContext.aoi fold", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    useViewContextStore.getState().setViewContext({ page: "map" });
    vi.mocked(apiFetch).mockReset();
  });

  it("doesn't re-announce the agent's selection when its first area's geometry failed", async () => {
    // The layer keeps only the areas whose geometry loaded, so its first area
    // (and the aoi key deriveContext computes from it) is parcel 102, not the
    // stream's first, 101.
    vi.mocked(apiFetch).mockImplementation((path) =>
      Promise.resolve(
        String(path).startsWith("/api/geometry/")
          ? ({ ok: false, status: 404, statusText: "Not Found" } as Response)
          : ndjsonResponse([
              pickAoiSelectionLine({
                name: "Mining concessions in Riau",
                aois: [parcel("101"), parcel("102", { geometry: square(0) })],
              }),
              agentTextLine("Two parcels."),
            ])
      )
    );

    await useChatStore.getState().sendMessage("mining concessions in Riau");
    await vi.waitFor(() =>
      expect(useChatStore.getState().lastSentContext.aoi).toBe(
        "Mining concessions in Riau|mining:102"
      )
    );
    await useChatStore.getState().sendMessage("and since 2020?");

    expect(sentUiContext(1)?.aoi_selected).toBeUndefined();
  });

  it("keeps two same-name parcels of one selection apart", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        pickAoiSelectionLine({
          name: "Mining concessions in Riau",
          aois: [
            parcel("101", { geometry: square(0) }),
            parcel("102", { geometry: square(5) }),
          ],
        }),
      ])
    );

    await useChatStore.getState().sendMessage("mining concessions in Riau");
    await vi.waitFor(() =>
      expect(
        useMapStore
          .getState()
          .layers.some((l) => l.id === "Mining concessions in Riau")
      ).toBe(true)
    );

    const { layers, geoJsonRegistry } = useMapStore.getState();
    const layer = layers.find((l) => l.id === "Mining concessions in Riau")!;
    const resolved = (layer.featureRefs ?? []).map(
      (ref) => findRegistryEntry(geoJsonRegistry, ref)?.data
    );
    expect(geoJsonRegistry).toHaveLength(2);
    expect(resolved).toEqual([square(0), square(5)]);
  });
});

// --- a turn sent from a dashboard leaves the map alone ---------------------

describe("chat on a dashboard leaves the map unchanged", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    vi.mocked(apiFetch).mockReset();
    useViewContextStore.getState().setViewContext({
      page: "dashboard",
      dashboard_id: "dash-1",
    });
  });

  it("shows the area card but adds no area layer", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        pickAoiSelectionLine({
          name: "Mining concessions in Riau",
          aois: [parcel("101", { geometry: square(0) })],
        }),
      ])
    );

    await useChatStore.getState().sendMessage("mining concessions in Riau");
    await vi.waitFor(() =>
      expect(
        useChatStore.getState().messages.some((m) => m.type === "area-card")
      ).toBe(true)
    );

    expect(useMapStore.getState().layers).toEqual([]);
    // The agent's area changed and the map's did not.
    expect(useChatStore.getState().lastSentContext.aoi).toBe(
      UNKNOWN_CONTEXT_KEY
    );
  });

  it("sets the agent's area back to the map's on the next message from the map", async () => {
    const pará = {
      name: "Pará",
      source: "gadm",
      src_id: "BRA.14_1",
      subtype: "state-province",
    };
    useMapStore.getState().addLayer({
      id: "Pará",
      name: "Pará",
      type: "geojson",
      visible: true,
      selectionName: "Pará",
      aoiSelection: { name: "Pará", aois: [pará] },
    });
    // Pará was announced from the map earlier in this conversation.
    const { keys } = deriveContext(useMapStore.getState().layers, [], null);
    useChatStore.setState({ lastSentContext: keys });
    vi.mocked(apiFetch).mockImplementation((path) =>
      Promise.resolve(
        String(path).startsWith("/api/geometry/")
          ? ({ ok: false, status: 404, statusText: "Not Found" } as Response)
          : ndjsonResponse([
              pickAoiSelectionLine({
                name: "Kenya",
                aois: [parcel("KEN", { geometry: square(0) })],
              }),
              agentTextLine("Kenya."),
            ])
      )
    );

    await useChatStore.getState().sendMessage("show Kenya");
    await vi.waitFor(() =>
      expect(useChatStore.getState().lastSentContext.aoi).toBe(
        UNKNOWN_CONTEXT_KEY
      )
    );
    useViewContextStore.getState().setViewContext({ page: "map" });
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([agentTextLine("OK.")])
    );
    await useChatStore.getState().sendMessage("analyse it");

    const chatCalls = vi
      .mocked(apiFetch)
      .mock.calls.filter(([path]) => path === "/api/chat");
    const body = JSON.parse(String(chatCalls.at(-1)![1]!.body));
    expect(body.ui_context?.aoi_selected?.aoi_name).toBe("Pará");
  });

  it("shows the dataset card but leaves the map's dataset layers alone", async () => {
    useMapStore.getState().addLayer({
      id: "dataset-4",
      name: "Tree cover loss",
      type: "raster",
      visible: true,
      datasetId: 4,
      tileUrl: "https://example.com/tcl",
    });
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        pickDatasetLine({
          dataset_id: 12,
          dataset_name: "Land GHG Monitoring System (LGMS)",
          tile_url: "https://example.com/lulucf",
          reason: "test",
        }),
      ])
    );

    await useChatStore.getState().sendMessage("show LGMS");
    await vi.waitFor(() =>
      expect(
        useChatStore.getState().messages.some((m) => m.type === "widget")
      ).toBe(true)
    );

    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual([
      "dataset-4",
    ]);
  });

  it("sends no map selection and no chips, then announces the map from the map", async () => {
    useMapStore.getState().addLayer({
      id: "dataset-4",
      name: "Tree cover loss",
      type: "raster",
      visible: true,
      datasetId: 4,
      tileUrl: "https://example.com/tcl",
    });
    vi.mocked(apiFetch).mockImplementation(() =>
      Promise.resolve(ndjsonResponse([agentTextLine("OK.")]))
    );

    await useChatStore.getState().sendMessage("summarise this dashboard");

    expect(sentUiContext(0)).toBeUndefined();
    const userMessage = useChatStore
      .getState()
      .messages.find((m) => m.type === "user");
    expect(userMessage?.context).toBeUndefined();

    useViewContextStore.getState().setViewContext({ page: "map" });
    await useChatStore.getState().sendMessage("and on the map?");

    expect(sentUiContext(1)?.dataset_selected).toBeDefined();
  });
});

// --- loading a thread fills the chat and leaves the map --------------------

/** A replayed human line that carries the area and dates sent with it. */
function humanLineWithContext(text: string): string {
  const line = JSON.parse(humanLine(text));
  const update = JSON.parse(line.update);
  update.aoi_selection = { name: "Kenya", aois: [parcel("KEN")] };
  update.start_date = "2015-01-01";
  update.end_date = "2020-12-31";
  line.update = JSON.stringify(update);
  return JSON.stringify(line);
}

describe("fetchThread leaves the map unchanged", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    useChatStore.setState({ dateRange: null });
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    vi.mocked(apiFetch).mockReset();
    useViewContextStore.getState().setViewContext({ page: "map" });
  });

  it("replays the cards, keeps the map, and builds chips from the stored message", async () => {
    useMapStore.getState().addLayer({
      id: "dataset-4",
      name: "Tree cover loss",
      type: "raster",
      visible: true,
      datasetId: 4,
      tileUrl: "https://example.com/tcl",
    });
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        humanLineWithContext("show Kenya"),
        pickAoiSelectionLine({
          name: "Kenya",
          aois: [parcel("KEN", { geometry: square(0) })],
        }),
        pickDatasetLine({
          dataset_id: 12,
          dataset_name: "Land GHG Monitoring System (LGMS)",
          tile_url: "https://example.com/lulucf",
          reason: "test",
        }),
        agentTextLine("Kenya and LGMS."),
      ])
    );

    await useChatStore.getState().fetchThread("thread-1");
    await vi.waitFor(() =>
      expect(
        useChatStore.getState().messages.some((m) => m.type === "area-card")
      ).toBe(true)
    );

    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual([
      "dataset-4",
    ]);
    expect(useChatStore.getState().dateRange).toBeNull();
    const userMessage = useChatStore
      .getState()
      .messages.find((m) => m.type === "user");
    expect(userMessage?.context).toEqual({
      areas: ["Kenya"],
      daterange: { start_date: "2015-01-01", end_date: "2020-12-31" },
    });
  });

  it("announces the map and clears the rest on the first message from the map", async () => {
    useMapStore.getState().addLayer({
      id: "dataset-4",
      name: "Tree cover loss",
      type: "raster",
      visible: true,
      datasetId: 4,
      tileUrl: "https://example.com/tcl",
    });
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([humanLineWithContext("show Kenya"), agentTextLine("OK")])
    );
    await useChatStore.getState().fetchThread("thread-1");
    expect(useChatStore.getState().lastSentContext).toEqual(
      unknownContextKeys()
    );

    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([agentTextLine("OK.")])
    );
    await useChatStore.getState().sendMessage("and here?");

    const ui = sentUiContext(0);
    expect(ui?.dataset_selected).toBeDefined();
    expect(ui?.aoi_selected).toBeNull();
    expect(ui?.daterange_selected).toBeNull();
  });
});

// --- nudge state → "nudge" chat message -----------------------------------

/**
 * One NDJSON line as the backend streams it for a tool turn whose agent
 * state update carries a `nudge` (dataset_choice, aoi_choice, send_nudge…).
 */
function toolNudgeLine(tool: string, nudge: Nudge): string {
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-30T00:00:00.000Z",
    update: JSON.stringify({
      nudge,
      messages: [
        {
          lc: 1,
          type: "constructor",
          id: ["x"],
          kwargs: {
            content: "ok",
            type: "tool",
            name: tool,
            id: `m-${tool}`,
            response_metadata: {},
          },
        },
      ],
    }),
  });
}

const aoiNudge: Nudge = {
  type: "aoi_choice",
  options: [
    "Puri, Puri, Uíge, Angola - (municipality) [AGO]",
    "Puri, Odisha, India - (district-county) [IND]",
  ],
  data: [
    {
      source: "gadm",
      src_id: "AGO.17.11.1_1",
      name: "Puri, Puri, Uíge, Angola",
      subtype: "municipality",
      bbox: [15.4949, -7.8846, 15.8243, -7.43],
    },
    {
      source: "gadm",
      src_id: "IND.26.26_1",
      name: "Puri, Odisha, India",
      subtype: "district-county",
      bbox: [85.0865, 19.4617, 86.3727, 20.1884],
    },
  ],
};

const nudgeMessages = () =>
  useChatStore.getState().messages.filter((m) => m.type === "nudge");

describe("nudge stream state → nudge chat message", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders the nudge after the assistant text that asks the question", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        toolNudgeLine("pick_aoi", aoiNudge),
        agentTextLine("Which Puri did you mean?"),
      ])
    );

    await useChatStore.getState().sendMessage("search for areas named puri");

    const messages = useChatStore.getState().messages;
    const textIndex = messages.findIndex(
      (m) => m.type === "assistant" && m.message === "Which Puri did you mean?"
    );
    const nudgeIndex = messages.findIndex((m) => m.type === "nudge");
    expect(textIndex).toBeGreaterThan(-1);
    expect(nudgeIndex).toBe(textIndex + 1);
    expect(messages[nudgeIndex].nudge).toEqual(aoiNudge);
  });

  it("flushes a buffered nudge at stream end when no assistant text follows", async () => {
    // The backend guarantees a trailing text turn after every nudge; this is
    // the safety net for a dropped/errored final turn.
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([toolNudgeLine("send_nudge", aoiNudge)])
    );

    await useChatStore.getState().sendMessage("search for areas named puri");

    expect(nudgeMessages()).toHaveLength(1);
    expect(nudgeMessages()[0].nudge).toEqual(aoiNudge);
  });

  it("does not add an area card for a pick_aoi turn that only carries a nudge", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        toolNudgeLine("pick_aoi", aoiNudge),
        agentTextLine("Which Puri did you mean?"),
      ])
    );

    await useChatStore.getState().sendMessage("search for areas named puri");

    expect(nudgeMessages()).toHaveLength(1);
    expect(
      useChatStore.getState().messages.some((m) => m.type === "area-card")
    ).toBe(false);
  });

  it("replays identically through fetchThread", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        humanLine("search for areas named puri"),
        toolNudgeLine("pick_aoi", aoiNudge),
        agentTextLine("Which Puri did you mean?"),
      ])
    );

    await useChatStore.getState().fetchThread("thread-1");

    const messages = useChatStore.getState().messages;
    const textIndex = messages.findIndex(
      (m) => m.type === "assistant" && m.message === "Which Puri did you mean?"
    );
    const nudgeIndex = messages.findIndex((m) => m.type === "nudge");
    expect(textIndex).toBeGreaterThan(-1);
    expect(nudgeIndex).toBe(textIndex + 1);
    expect(messages[nudgeIndex].nudge).toEqual(aoiNudge);
  });

  it("flushes at replay end too when the stored thread lacks the trailing text", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        humanLine("search for areas named puri"),
        toolNudgeLine("pick_aoi", aoiNudge),
      ])
    );

    await useChatStore.getState().fetchThread("thread-1");

    expect(nudgeMessages()).toHaveLength(1);
    expect(nudgeMessages()[0].nudge).toEqual(aoiNudge);
  });
});

/** One NDJSON line for a pick_aoi result that names an area but carries no geometry. */
function pickAoiLine(aoi: {
  name: string;
  source: string;
  src_id: string;
  subtype: string;
}): string {
  return JSON.stringify({
    node: "tools",
    timestamp: "2026-07-30T00:00:00.500Z",
    update: JSON.stringify({
      aoi_selection: { name: aoi.name, aois: [aoi] },
      messages: [
        {
          lc: 1,
          type: "constructor",
          id: ["x"],
          kwargs: {
            content: `Selected ${aoi.name}`,
            type: "tool",
            name: "pick_aoi",
            id: "m-pick-aoi",
            response_metadata: {},
          },
        },
      ],
    }),
  });
}

/** The line the backend emits when a stream update fails (src/api/services/chat.py). */
function errorNodeLine(): string {
  return JSON.stringify({
    node: "error",
    update: JSON.stringify({
      error: true,
      message: "boom",
      error_type: "ValueError",
      type: "stream_processing_error",
    }),
  });
}

// --- completedAnswers: the "a live answer finished" signal ---------------

describe("chatStore.completedAnswers", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const completed = () => useChatStore.getState().completedAnswers;

  it("starts at 0 and is zeroed by reset()", () => {
    expect(completed()).toBe(0);
    useChatStore.setState({ completedAnswers: 3 });
    useChatStore.getState().reset();
    expect(completed()).toBe(0);
  });

  it("counts a turn that ends in an assistant reply", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([agentTextLine("Pará lost 1.2 Mha.")])
    );
    await useChatStore.getState().sendMessage("How much has Pará lost?");
    expect(completed()).toBe(1);
    // Signalled after the turn has fully settled.
    expect(useChatStore.getState().isLoading).toBe(false);
  });

  it("records which question the last counted answer belongs to", async () => {
    const lastAnswered = () => useChatStore.getState().lastAnsweredQuestionId;
    expect(lastAnswered()).toBeNull();
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([agentTextLine("An answer.")])
    );
    await useChatStore.getState().sendMessage("one");
    const firstId = useChatStore
      .getState()
      .messages.find((m) => m.type === "user")!.id;
    expect(lastAnswered()).toBe(firstId);

    // A failed turn and a clarifying turn leave it on the first question.
    vi.mocked(apiFetch).mockResolvedValue(ndjsonResponse([errorNodeLine()]));
    await useChatStore.getState().sendMessage("two");
    expect(lastAnswered()).toBe(firstId);
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        toolNudgeLine("pick_aoi", aoiNudge),
        agentTextLine("Which Puri did you mean?"),
      ])
    );
    await useChatStore.getState().sendMessage("three");
    expect(lastAnswered()).toBe(firstId);

    useChatStore.getState().reset();
    expect(lastAnswered()).toBeNull();
  });

  it("counts a narrated answer (two assistant messages) once", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        agentTextLine("Let me look that up."),
        agentTextLine("Pará lost 1.2 Mha."),
      ])
    );
    await useChatStore.getState().sendMessage("How much has Pará lost?");
    expect(completed()).toBe(1);
  });

  it("counts each answered turn", async () => {
    vi.mocked(apiFetch).mockImplementation(() =>
      Promise.resolve(ndjsonResponse([agentTextLine("An answer.")]))
    );
    await useChatStore.getState().sendMessage("one");
    await useChatStore.getState().sendMessage("two");
    expect(completed()).toBe(2);
  });

  it("doesn't count a clarification (the turn ends in a nudge)", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        toolNudgeLine("pick_aoi", aoiNudge),
        agentTextLine("Which Puri did you mean?"),
      ])
    );
    await useChatStore.getState().sendMessage("search for areas named puri");
    expect(completed()).toBe(0);
  });

  it("doesn't count a turn with a server-side timeout error", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        agentTextLine("Working on it."),
        errorToolLine("timeout", "Request timed out."),
      ])
    );
    await useChatStore.getState().sendMessage("hello");
    expect(
      useChatStore.getState().messages.some((m) => m.type === "error")
    ).toBe(true);
    expect(completed()).toBe(0);
  });

  it("counts an answer whose map display failed (a client-side tool error)", async () => {
    // pick_aoi's geometry fetch fails, so the handler adds an error message,
    // but the agent's answer is complete.
    vi.mocked(apiFetch).mockImplementation((path) =>
      Promise.resolve(
        String(path).startsWith("/api/geometry/")
          ? ({ ok: false, status: 404, statusText: "Not Found" } as Response)
          : ndjsonResponse([
              pickAoiLine({
                name: "Pará, Brazil",
                source: "gadm",
                src_id: "BRA.14_1",
                subtype: "state-province",
              }),
              agentTextLine("Pará lost 1.2 Mha."),
            ])
      )
    );
    await useChatStore.getState().sendMessage("How much has Pará lost?");
    await vi.waitFor(() =>
      expect(
        useChatStore
          .getState()
          .messages.some(
            (m) =>
              m.type === "error" &&
              m.message.startsWith("AOI tool executed but failed")
          )
      ).toBe(true)
    );
    expect(completed()).toBe(1);
  });

  it("doesn't count a turn the backend's error node interrupted", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([agentTextLine("Pará lost 1.2 Mha."), errorNodeLine()])
    );
    await useChatStore.getState().sendMessage("How much has Pará lost?");
    expect(completed()).toBe(0);
  });

  it("doesn't count a turn with no assistant reply", async () => {
    vi.mocked(apiFetch).mockResolvedValue(ndjsonResponse([]));
    await useChatStore.getState().sendMessage("hello");
    expect(completed()).toBe(0);
  });

  it("doesn't count a turn the user stopped", async () => {
    vi.mocked(apiFetch).mockImplementation((_path, init) =>
      Promise.resolve(makeAbortableResponse(init!.signal as AbortSignal))
    );
    const promise = useChatStore.getState().sendMessage("hello");
    useChatStore.getState().cancelRequest();
    await promise;
    expect(completed()).toBe(0);
  });

  it("doesn't count a rejected request (e.g. quota exhausted)", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      ok: false,
      status: 429,
    } as Response);
    await useChatStore.getState().sendMessage("hello");
    expect(completed()).toBe(0);
  });

  it("doesn't count a turn whose thread was reset mid-stream", async () => {
    let finish: (value: Response) => void = () => {};
    vi.mocked(apiFetch).mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      })
    );
    const promise = useChatStore.getState().sendMessage("hello");
    useChatStore.getState().reset();
    finish(ndjsonResponse([agentTextLine("An answer.")]));
    await promise;
    expect(completed()).toBe(0);
  });

  it("is never touched by fetchThread, however many answers the thread holds", async () => {
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([
        humanLine("How much has Pará lost?"),
        agentTextLine("Pará lost 1.2 Mha."),
        humanLine("And Amazonas?"),
        agentTextLine("Amazonas lost 0.8 Mha."),
      ])
    );
    await useChatStore.getState().fetchThread("thread-1");
    expect(
      useChatStore.getState().messages.filter((m) => m.type === "assistant")
    ).toHaveLength(2);
    expect(completed()).toBe(0);
  });
});

describe("chatStore transient messages and the profile card", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const cards = () =>
    useChatStore.getState().messages.filter((m) => m.type === "profile-prompt");

  it("upsertProfileAsk appends one transient card that carries no data", () => {
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });
    useChatStore.getState().upsertProfileAsk("profile-prompt");

    const last = useChatStore.getState().messages.at(-1)!;
    expect(last).toMatchObject({
      type: "profile-prompt",
      message: "",
      transient: true,
    });
    expect(Object.keys(last).sort()).toEqual(
      ["id", "message", "timestamp", "transient", "type"].sort()
    );
  });

  it("keeps a single card: a new ask replaces the one still showing", () => {
    useChatStore.getState().upsertProfileAsk("profile-prompt");
    const first = cards()[0].id;
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });
    useChatStore.getState().upsertProfileAsk("profile-prompt");

    expect(cards()).toHaveLength(1);
    expect(cards()[0].id).not.toBe(first);
    expect(useChatStore.getState().messages.at(-1)?.type).toBe(
      "profile-prompt"
    );
  });

  it("keeps one profile ask: the banner and the card replace each other", () => {
    const types = () =>
      useChatStore
        .getState()
        .messages.filter((m) => m.transient)
        .map((m) => m.type);
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });

    useChatStore.getState().upsertProfileAsk("profile-nudge");
    expect(types()).toEqual(["profile-nudge"]);
    expect(useChatStore.getState().messages.at(-1)).toMatchObject({
      type: "profile-nudge",
      message: "",
      transient: true,
    });

    useChatStore.getState().upsertProfileAsk("profile-prompt");
    expect(types()).toEqual(["profile-prompt"]);

    useChatStore.getState().upsertProfileAsk("profile-nudge");
    expect(types()).toEqual(["profile-nudge"]);
  });

  it("removes one message by id and leaves the rest", () => {
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });
    useChatStore.getState().upsertProfileAsk("profile-prompt");
    const before = useChatStore.getState().messages;
    const cardId = before.at(-1)!.id;

    useChatStore.getState().removeMessage(cardId);

    const after = useChatStore.getState().messages;
    expect(after).toHaveLength(before.length - 1);
    expect(after.some((m) => m.id === cardId)).toBe(false);
    expect(after.at(-1)?.message).toBe("A");
  });

  it("drops transient messages, the unanswered card among them, when the next question is sent", async () => {
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });
    useChatStore.getState().upsertProfileAsk("profile-prompt");
    useChatStore
      .getState()
      .addMessage({ type: "warning", message: "W", transient: true });
    vi.mocked(apiFetch).mockResolvedValue(ndjsonResponse([agentTextLine("B")]));

    await useChatStore.getState().sendMessage("next question");

    const messages = useChatStore.getState().messages;
    expect(messages.some((m) => m.transient)).toBe(false);
    expect(messages.map((m) => m.message)).toEqual(
      expect.arrayContaining(["A", "next question", "B"])
    );
  });
});

describe("draft prompt", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("hands the draft over exactly once", () => {
    useChatStore.getState().setDraftPrompt("hello");
    expect(useChatStore.getState().takeDraftPrompt()).toBe("hello");
    expect(useChatStore.getState().draftPrompt).toBeNull();
    expect(useChatStore.getState().takeDraftPrompt()).toBeNull();
  });

  it("replaces an earlier draft that was not taken", () => {
    useChatStore.getState().setDraftPrompt("first");
    useChatStore.getState().setDraftPrompt("second");
    expect(useChatStore.getState().takeDraftPrompt()).toBe("second");
  });

  it("is cleared by reset()", () => {
    useChatStore.getState().setDraftPrompt("hello");
    useChatStore.getState().reset();
    expect(useChatStore.getState().draftPrompt).toBeNull();
  });
});
