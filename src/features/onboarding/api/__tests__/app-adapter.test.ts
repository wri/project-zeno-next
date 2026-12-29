import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/features/analysis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/features/analysis")>()),
  cancelRunningAnalyses: vi.fn(),
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { cancelRunningAnalyses } from "@/src/features/analysis";
import {
  agentTextLine,
  ndjsonResponse,
} from "@/app/store/__tests__/stream-fixtures";
import { useAuthStore } from "@/src/entities/session";
import useChatStore from "@/app/store/chatStore";
import useInsightStore from "@/app/store/insightStore";
import type { Layer } from "@/app/store/layerManagerSlice";
import useMapStore from "@/app/store/mapStore";
import useSidebarStore from "@/app/store/sidebarStore";
import type { ChatMessage } from "@/src/entities/chat";
import type { InsightWidget } from "@/src/entities/insight";
import { useSelectionStore } from "@/src/features/analysis";

import {
  latestAnswerFailedSince,
  latestQuestionAnswered,
  noAnswerSince,
  answeredCount,
  chatMessageCount,
  chatSettledSince,
  clearAreasAndCharts,
  clearMap,
  handRunChartFailed,
  lastTurnAsksToChoose,
  leadChartShowsWorking,
  openAreasPanel,
  openDataCatalog,
  prefillChatInput,
  promptsExhausted,
  sentMessageSince,
  currentThreadHref,
  isConversationStarted,
  subscribeToApp,
} from "../app-adapter";

const msg = (type: ChatMessage["type"], extra: Partial<ChatMessage> = {}) =>
  ({
    id: Math.random().toString(36),
    type,
    message: "",
    timestamp: new Date().toISOString(),
    ...extra,
  }) as ChatMessage;

const setChat = (messages: ChatMessage[], isLoading = false) =>
  useChatStore.setState({ messages, isLoading });

beforeEach(() => setChat([]));

describe("chat progress predicates", () => {
  it("ignores messages from before the baseline", () => {
    setChat([msg("user"), msg("area-card")]);
    const baseline = chatMessageCount();
    expect(sentMessageSince(baseline)).toBe(false);
    expect(sentMessageSince(0)).toBe(true);
  });

  it("is not settled while the answer streams", () => {
    setChat([msg("assistant")]);
    const baseline = chatMessageCount();
    setChat([msg("assistant"), msg("user"), msg("area-card")], true);
    expect(sentMessageSince(baseline)).toBe(true);
    expect(chatSettledSince(baseline)).toBe(false);
  });

  it("is settled once streaming stops after a sent message", () => {
    setChat([msg("user"), msg("assistant")], false);
    expect(chatSettledSince(0)).toBe(true);
    setChat([msg("assistant")], false);
    expect(chatSettledSince(0)).toBe(false);
  });

  it("sees the next question when a message before the baseline goes", () => {
    setChat([msg("assistant"), msg("analyse-nudge")]);
    const baseline = chatMessageCount();
    setChat([msg("assistant"), msg("user")]);
    expect(sentMessageSince(baseline)).toBe(true);
  });

  it("sees the next question when sending it drops a profile ask", async () => {
    useChatStore.getState().reset();
    useChatStore.getState().addMessage({ type: "assistant", message: "A" });
    useChatStore.getState().upsertProfileAsk("profile-prompt");
    const baseline = chatMessageCount();
    vi.mocked(apiFetch).mockResolvedValue(ndjsonResponse([agentTextLine("B")]));

    await useChatStore.getState().sendMessage("Tree cover loss in Kenya");

    const { messages } = useChatStore.getState();
    // The shift: the ask is gone, so the question took its index.
    expect(messages.some((m) => m.transient)).toBe(false);
    expect(sentMessageSince(baseline)).toBe(true);
    expect(chatSettledSince(baseline)).toBe(true);
  });
});

describe("answer predicates", () => {
  beforeEach(() =>
    useChatStore.setState({ completedAnswers: 2, lastAnsweredQuestionId: null })
  );

  it("latestAnswerFailedSince is false until a question was sent and has finished", () => {
    expect(latestAnswerFailedSince(0)).toBe(false);
    setChat([msg("user")], true);
    expect(latestAnswerFailedSince(0)).toBe(false);
  });

  it("latestAnswerFailedSince is true when the question finished without an answer", () => {
    setChat([msg("user"), msg("error")], false);
    expect(latestAnswerFailedSince(0)).toBe(true);
  });

  it("latestAnswerFailedSince is false when the chat store counted the answer", () => {
    const question = msg("user");
    setChat([question, msg("assistant")], false);
    useChatStore.setState({ lastAnsweredQuestionId: question.id });
    expect(latestQuestionAnswered()).toBe(true);
    expect(latestAnswerFailedSince(0)).toBe(false);
  });

  it("latestAnswerFailedSince judges a follow-up after an earlier answer", () => {
    const first = msg("user");
    setChat([first, msg("assistant"), msg("user"), msg("error")], false);
    useChatStore.setState({ lastAnsweredQuestionId: first.id });
    expect(latestQuestionAnswered()).toBe(false);
    expect(latestAnswerFailedSince(0)).toBe(true);
  });

  it("noAnswerSince holds while the answer count has not moved, even after a failed follow-up", () => {
    const answers = answeredCount();
    expect(noAnswerSince(0, answers)).toBe(false);
    setChat([msg("user"), msg("error")], false);
    expect(noAnswerSince(0, answers)).toBe(true);
    useChatStore.setState({ completedAnswers: answers + 1 });
    expect(noAnswerSince(0, answers)).toBe(false);
  });
});

describe("lastTurnAsksToChoose", () => {
  it("is true when the last question's turn ends by asking to choose", () => {
    setChat([msg("user"), msg("assistant"), msg("nudge")]);
    expect(lastTurnAsksToChoose()).toBe(true);
  });

  it("is false for an answer, an error, or no question", () => {
    setChat([msg("user"), msg("assistant")]);
    expect(lastTurnAsksToChoose()).toBe(false);
    setChat([msg("user"), msg("error")]);
    expect(lastTurnAsksToChoose()).toBe(false);
    setChat([msg("assistant"), msg("nudge")]);
    expect(lastTurnAsksToChoose()).toBe(false);
  });

  it("looks only at the last turn, not a choice asked earlier", () => {
    setChat([
      msg("user"),
      msg("assistant"),
      msg("nudge"),
      msg("user"),
      msg("assistant"),
    ]);
    expect(lastTurnAsksToChoose()).toBe(false);
  });

  it("agrees with the chat store, which counts no answer for it", async () => {
    // A tool turn whose state carries a nudge, as the backend streams it.
    const nudgeLine = JSON.stringify({
      node: "tools",
      timestamp: "2026-07-30T00:00:00.000Z",
      update: JSON.stringify({
        nudge: { type: "clarify", options: ["Puri, India", "Puri, Angola"] },
        messages: [
          {
            lc: 1,
            type: "constructor",
            id: ["x"],
            kwargs: {
              content: "ok",
              type: "tool",
              name: "send_nudge",
              id: "m-send_nudge",
              response_metadata: {},
            },
          },
        ],
      }),
    });
    useChatStore.getState().reset();
    vi.mocked(apiFetch).mockResolvedValue(
      ndjsonResponse([nudgeLine, agentTextLine("Which Puri did you mean?")])
    );
    const answers = answeredCount();

    await useChatStore.getState().sendMessage("Puri");

    expect(answeredCount()).toBe(answers);
    expect(lastTurnAsksToChoose()).toBe(true);
  });
});

describe("promptsExhausted", () => {
  it("follows the allowance the server reported", () => {
    useAuthStore.setState({ usedPrompts: 24, totalPrompts: 25 });
    expect(promptsExhausted()).toBe(false);
    useAuthStore.setState({ usedPrompts: 25, totalPrompts: 25 });
    expect(promptsExhausted()).toBe(true);
    useAuthStore.setState({ usedPrompts: 26, totalPrompts: 25 });
    expect(promptsExhausted()).toBe(true);
  });
});

describe("setting the stage", () => {
  beforeEach(() => {
    useSidebarStore.setState({
      areasPanelOpen: false,
      areasPanelFilter: "mine",
      catalogCategory: "wildfires",
    });
  });

  it("stops a chart still loading, so it can't land on the cleared map", () => {
    vi.mocked(cancelRunningAnalyses).mockClear();
    clearMap();
    expect(cancelRunningAnalyses).toHaveBeenCalledTimes(1);
  });

  it("clears the map back to the All catalogue category, so every tour row shows", () => {
    clearMap();
    expect(useSidebarStore.getState().catalogCategory).toBe("all");
  });

  it("opens the Data Catalog on All, whatever category was last picked", () => {
    openDataCatalog();
    const { dataCatalogOpen, catalogCategory } = useSidebarStore.getState();
    expect(dataCatalogOpen).toBe(true);
    expect(catalogCategory).toBe("all");
  });

  it("clears the map back to the Boundaries tab, where the tour's cards are", () => {
    clearMap();
    expect(useSidebarStore.getState().areasPanelFilter).toBe("boundaries");
  });

  it("opens the Areas panel on Boundaries, whatever tab was last used", () => {
    openAreasPanel();
    const { areasPanelOpen, areasPanelFilter } = useSidebarStore.getState();
    expect(areasPanelOpen).toBe(true);
    expect(areasPanelFilter).toBe("boundaries");
  });
});

const layer = (over: Partial<Layer> & Pick<Layer, "id">): Layer => ({
  name: over.id,
  type: "geojson",
  visible: true,
  ...over,
});
const aoi = (source: string, src_id: string, name = src_id) => ({
  name,
  source,
  src_id,
  subtype: "x",
});
const widget = (over: Partial<InsightWidget> = {}): InsightWidget => ({
  id: Math.random().toString(36),
  type: "bar",
  title: "t",
  description: "",
  data: [],
  xAxis: "x",
  yAxis: "y",
  ...over,
});
const TCL_LAYER = layer({ id: "tcl", type: "raster", datasetId: 4 });
const KENYA = layer({
  id: "Kenya",
  featureRefs: [{ name: "Kenya", source: "gadm", srcId: "KEN" }],
  aoiSelection: { name: "Kenya", aois: [aoi("gadm", "KEN", "Kenya")] },
});

describe("the chat question's stage", () => {
  beforeEach(() => {
    useMapStore.setState({
      selectAreaLayer: "GADM",
      boundaryOpacity: 1,
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      selectionMode: undefined,
    });
    useInsightStore.getState().clearInsights();
  });

  it("takes the area and charts off but keeps the dataset", () => {
    vi.mocked(cancelRunningAnalyses).mockClear();
    useMapStore.setState({ layers: [TCL_LAYER, KENYA] });
    useInsightStore.setState({ insights: [widget()] });
    useSelectionStore.getState().select({
      name: "Kenya",
      source: "gadm",
      srcId: "KEN",
    });

    clearAreasAndCharts();

    expect(useMapStore.getState().layers.map((l) => l.id)).toEqual(["tcl"]);
    expect(useInsightStore.getState().insights).toEqual([]);
    // Or the View analysis nudge would offer Kenya again.
    expect(useSelectionStore.getState().selection).toBeNull();
    expect(cancelRunningAnalyses).toHaveBeenCalledTimes(1);
  });

  it("withdraws the offers for the old area, keeping what the user ran", () => {
    useMapStore.setState({ layers: [TCL_LAYER, KENYA] });
    const ran = msg("view-analysis-nudge", {
      viewAnalysisSuggestion: {
        area: { name: "Kenya", source: "gadm", srcId: "KEN" },
        datasetId: 4,
        datasetName: "Tree cover loss",
        startDate: "2001-01-01",
        endDate: "2025-12-31",
        accepted: true,
      },
    });
    setChat([
      ran,
      msg("analyse-nudge", {
        analyseSuggestion: {
          areaName: "Kenya",
          datasetId: 4,
          datasetName: "Tree cover loss",
        },
      }),
      msg("create-dashboard-nudge", {
        createDashboardSuggestion: {
          areaName: "Kenya",
          source: "gadm",
          srcId: "KEN",
          subtype: "country",
        },
      }),
    ]);

    clearAreasAndCharts();

    expect(useChatStore.getState().messages.map((m) => m.id)).toEqual([ran.id]);
  });
});

describe("chart predicates", () => {
  beforeEach(() => {
    useInsightStore.getState().clearInsights();
    useChatStore.setState({ isGeneratingInsight: false, messages: [] });
  });

  const acceptedNudge = () =>
    msg("view-analysis-nudge", {
      viewAnalysisSuggestion: {
        area: { name: "Kenya", source: "gadm", srcId: "KEN" },
        datasetId: 4,
        datasetName: "Tree cover loss",
        startDate: "2001-01-01",
        endDate: "2025-12-31",
        accepted: true,
      },
    });

  it("sees a hand-run chart fail only once nothing is loading", () => {
    useChatStore.setState({
      messages: [acceptedNudge()],
      isGeneratingInsight: true,
    });
    expect(handRunChartFailed()).toBe(false);
    useChatStore.setState({ isGeneratingInsight: false });
    expect(handRunChartFailed()).toBe(true);
    useInsightStore.setState({ insights: [widget()] });
    expect(handRunChartFailed()).toBe(false);
  });

  it("offers Show working only on a chart made with the AI's code", () => {
    expect(leadChartShowsWorking()).toBe(false);
    useInsightStore.setState({ insights: [widget({ curated: true })] });
    expect(leadChartShowsWorking()).toBe(false);
    useInsightStore.setState({
      insights: [
        widget({ curated: true }),
        widget({
          curated: false,
          generation: { codeact_parts: [{ type: "code_block", content: "" }] },
        }),
      ],
    });
    expect(leadChartShowsWorking()).toBe(true);
  });
});

describe("prefillChatInput", () => {
  it("leaves the text in the chat store for the input to take", () => {
    prefillChatInput("Compare Kenya and Uganda");
    expect(useChatStore.getState().draftPrompt).toBe(
      "Compare Kenya and Uganda"
    );
    useChatStore.setState({ draftPrompt: null });
  });
});

describe("the conversation's thread", () => {
  it("has no href, and no conversation, before the first question", () => {
    useChatStore.setState({ currentThreadId: null });
    expect(currentThreadHref()).toBeNull();
    expect(isConversationStarted()).toBe(false);
  });

  it("is the thread's map URL once the conversation has one", () => {
    useChatStore.setState({ currentThreadId: "t-1" });
    expect(currentThreadHref()).toBe("/app/threads/t-1");
    expect(isConversationStarted()).toBe(true);
    useChatStore.setState({ currentThreadId: null });
  });
});

describe("subscribeToApp", () => {
  const changes = {
    chat: () => useChatStore.setState({ isLoading: false }),
    charts: () => useInsightStore.setState({ insights: [] }),
    "prompt allowance": () => useAuthStore.setState({ totalPrompts: 25 }),
    map: () => useMapStore.setState({ layers: [] }),
  };

  it.each(Object.entries(changes))(
    "calls back on a change to the %s, until stopped",
    (_, change) => {
      const onChange = vi.fn();
      const stop = subscribeToApp(onChange);
      change();
      expect(onChange).toHaveBeenCalled();
      stop();
      onChange.mockClear();
      change();
      expect(onChange).not.toHaveBeenCalled();
    }
  );
});
