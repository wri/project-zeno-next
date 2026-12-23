import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";

import JSON5 from "json5";
import {
  ChatMessage,
  ChatPrompt,
  LangChainResponse,
  LangChainUpdate,
  StreamMessage,
  QueryType,
  ToolStepData,
  Nudge,
  AnalyseSuggestion,
  ViewAnalysisSuggestion,
  CreateDashboardSuggestion,
} from "@/src/entities/chat";
import { BlogArticle } from "@/app/schemas/api/blogs/get";
import useMapStore from "./mapStore";
import {
  aoiContextKey,
  datasetContextKey,
  deriveContext,
  diffUiContext,
  emptyContextKeys,
  humanLineContext,
  UNKNOWN_CONTEXT_KEY,
  unknownContextKeys,
  isLayerActive,
  type ContextKeys,
} from "@/app/utils/messageContext";
import { enrichMapViewContext } from "@/app/utils/viewContext";
import { readDataStream } from "@/src/shared/lib/ndjson/read-data-stream";
import { parseStreamMessage } from "@/app/lib/parse-stream-message";
import { buildInsightChatMessages } from "@/app/lib/insight-chat-messages";
import { mergeCitedArticlesIntoMap } from "@/app/lib/blog-citations";
import { apiFetch } from "@/src/shared/api/api-client";
import { getToolErrorMessage, isKnownTool } from "@/app/lib/tool-display";
import { generateInsightsTool } from "./chat-tools/generateInsights";
import { pickAoiTool } from "./chat-tools/pickAoi";
import { pickDatasetTool } from "./chat-tools/pickDataset";
import { pullDataTool } from "./chat-tools/pullData";
import { showImageryTool } from "./chat-tools/showImagery";
import { showBoundaryLayerTool } from "./chat-tools/showBoundaryLayer";
import { isImageryTool } from "@/app/utils/imagery";
import { queryClient } from "@/src/shared/api/query-client";
import {
  dashboardKeys,
  invalidateAlertsSummaries,
} from "@/src/features/dashboards/api/query-keys";
import {
  showApiError,
  showError,
  showServiceUnavailableError,
} from "@/src/shared/lib/notify/error-handler";
import useAuthStore from "./authStore";
import useInsightStore from "./insightStore";
import { chatFeatureFlag } from "@/app/config/feature-flags";
import { isFeatureEnabled } from "@/src/shared/lib/feature-flags";
import { NET_FLUX_FEATURE_FLAG } from "@/app/constants/datasets";
import useAgentProfileStore from "./agentProfileStore";
import useViewContextStore from "./viewContextStore";

interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  // True only while the agent is actively generating an insight — i.e. between
  // the agent announcing a generate_insights tool call and that tool's result
  // arriving. Distinct from isLoading (true for the whole request) so the
  // insight workspace loading state surfaces only when an insight is on the way.
  isGeneratingInsight: boolean;
  // True only while the agent is actively building a mosaic — i.e. between
  // the agent announcing a show_imagery tool call and that tool's result
  // arriving. Drives the legend's "Updating mosaic…" state.
  isImageryUpdating: boolean;
  abortController: AbortController | null;
  currentThreadId: string | null;
  toolSteps: ToolStepData[];
  pendingTraceId: string | null;
  reasoningStartTime: number | null; // Timestamp when reasoning started
  citedArticlesBySlug: Record<string, BlogArticle>;
  // The selected date range — the one query concern with no map/layer
  // counterpart, so it is owned here directly.
  dateRange: { start: Date; end: Date } | null;
  // Per-slot identity of the context last sent to the backend on this thread.
  // The `/api/chat` `ui_context` is non-idempotent, so each slot is sent only
  // when it changes. Reset per thread (cleared by reset(), seeded by
  // fetchThread, folded forward by the agent's own pick_aoi/pick_dataset).
  lastSentContext: ContextKeys;
  // Layer ids the user dismissed from the chat-input context chips. Map layers
  // stay visible; only the next message's ui_context / chip snapshot omits them.
  excludedContextLayerIds: string[];
  // Answers completed live on this thread: bumped by sendMessage when a turn
  // ends in an assistant reply (not a clarification nudge, error or stop).
  // fetchThread never touches it, so a replayed thread doesn't count. A
  // signal for UI that reacts to a finished answer (the front door's profile
  // ask); reset() zeroes it, so watch for increases.
  completedAnswers: number;
  // The user message the last counted answer belongs to. A count alone can't
  // say whether the *latest* question was answered once an earlier one was;
  // this can. Set with completedAnswers, never by thread replay, cleared by
  // reset().
  lastAnsweredQuestionId: string | null;
  // Text another feature (the onboarding tour) wants in the chat input: the
  // input adopts it once via takeDraftPrompt. Client-only; never sent to the
  // backend. reset() clears it, so a new conversation starts without it.
  draftPrompt: string | null;
}

interface ChatActions {
  reset: () => void;
  setDraftPrompt: (text: string) => void;
  takeDraftPrompt: () => string | null;
  addMessage: (
    message: Omit<ChatMessage, "id" | "timestamp"> & { timestamp?: string }
  ) => void;
  removeMessage: (messageId: string) => void;
  upsertProfileAsk: (type: ProfileAskType) => void;
  upsertAnalyseNudge: (suggestion: AnalyseSuggestion) => void;
  clearPendingAnalyseNudge: () => void;
  acceptAnalyseNudge: (messageId: string) => void;
  upsertViewAnalysisNudge: (suggestion: ViewAnalysisSuggestion) => void;
  acceptViewAnalysisNudge: (messageId: string) => void;
  upsertCreateDashboardNudge: (suggestion: CreateDashboardSuggestion) => void;
  addDashboardCard: (dashboardId: string, dashboardName?: string) => void;
  sendMessage: (
    message: string,
    queryType?: QueryType
  ) => Promise<{ isNew: boolean; id: string }>;
  setLoading: (loading: boolean) => void;
  setGeneratingInsight: (generating: boolean) => void;
  setImageryUpdating: (updating: boolean) => void;
  generateNewThread: () => string;
  fetchThread: (
    threadId: string,
    abortController?: AbortController
  ) => Promise<void>;
  cancelRequest: () => void;
  addToolStep: (toolData: StreamMessage) => void;
  clearToolSteps: () => void;
  attachToolStepsToLastUserMessage: (durationOverride?: number) => void;
  mergeCitedArticles: (articles: BlogArticle[]) => void;
  setDateRange: (range: { start: Date; end: Date }) => void;
  clearDateRange: () => void;
  excludeLayerFromContext: (layerId: string) => void;
  includeLayerInContext: (layerId: string) => void;
  // Fold the agent's own picks into the last-sent context so they are never
  // echoed back to the backend on the next user message.
  foldSentContext: (partial: Partial<ContextKeys>) => void;
}

const initialState: ChatState = {
  messages: [
    {
      id: "1",
      type: "system",
      // Rendered from the `chat.welcome` catalog message in the UI language
      // (see MessageBubble); the seed only marks the greeting's place.
      message: "",
      timestamp: new Date().toISOString(),
    },
  ],
  isLoading: false,
  isGeneratingInsight: false,
  isImageryUpdating: false,
  abortController: null,
  currentThreadId: null,
  toolSteps: [],
  pendingTraceId: null,
  reasoningStartTime: null,
  citedArticlesBySlug: {},
  dateRange: null,
  lastSentContext: emptyContextKeys(),
  excludedContextLayerIds: [],
  completedAnswers: 0,
  lastAnsweredQuestionId: null,
  draftPrompt: null,
};

/**
 * Parses a raw NDJSON line from the FastAPI LangChain stream into a
 * simplified StreamMessage. Returns null for unhandled / unrecognised lines.
 */
function parseLangChainLine(rawLine: string): StreamMessage | null {
  const langChainMessage: LangChainResponse = JSON.parse(rawLine);
  const updateObject = JSON5.parse(langChainMessage.update) as LangChainUpdate &
    Record<string, unknown>;
  const date = langChainMessage.timestamp
    ? new Date(langChainMessage.timestamp)
    : new Date();

  // Upstream emits trace metadata as a standalone update with no messages array
  if (updateObject.trace_id) {
    return {
      type: "other",
      name: "trace",
      timestamp: date.toISOString(),
      trace_id: updateObject.trace_id as string,
      ...(updateObject.trace_url
        ? { content: updateObject.trace_url as string }
        : {}),
    } as StreamMessage;
  }

  const lastMessage = updateObject.messages?.at(-1);
  const rawType = lastMessage?.kwargs?.type as
    | "ai"
    | "tool"
    | "human"
    | undefined;
  const messageType = rawType
    ? ({ ai: "agent", tool: "tools", human: "human" }[rawType] as
        | "agent"
        | "tools"
        | "human")
    : undefined;

  if (!messageType) return null;

  return parseStreamMessage(updateObject, messageType, date);
}

// The assistant line that precedes a dashboard-card message. Shared by the
// agent-driven path (dashboard_updated on the stream) and the manual one
// (addDashboardCard, from the create-dashboard nudge and the AOI menu) so a
// dashboard the user made by hand reads the same as one the agent made.
export function dashboardCreatedMessage(name?: string): string {
  return name
    ? `I've created the "${name}" dashboard. Open the card below to view it — I can keep adding insights to it as we explore.`
    : "I've created a dashboard for you. Open the card below to view it — I can keep adding insights to it as we explore.";
}

export function dashboardUpdatedMessage(name?: string): string {
  return name
    ? `I've updated the "${name}" dashboard. Open the card below to see the changes.`
    : "I've updated your dashboard. Open the card below to see the changes.";
}

// One dashboard card per dashboard per user turn: dashboard_updated fires on
// creation and again for every widget add, but a single navigation card is
// enough. Scanning back only to the last user message lets a later turn that
// touches the same dashboard surface the card again.
function dashboardCardExistsThisTurn(dashboardId: string): boolean {
  const messages = useChatStore.getState().messages;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.type === "user") return false;
    if (
      message.type === "dashboard-card" &&
      message.dashboardId === dashboardId
    ) {
      return true;
    }
  }
  return false;
}

function withoutTransient(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((m) => !m.transient);
}

const PROFILE_ASK_TYPES = ["profile-prompt", "profile-nudge"] as const;
type ProfileAskType = (typeof PROFILE_ASK_TYPES)[number];

function isProfileAsk(message: ChatMessage): boolean {
  return (PROFILE_ASK_TYPES as readonly string[]).includes(message.type);
}

/** The messages with `type` as the one profile ask, at the end. */
function withProfileAsk(
  messages: ChatMessage[],
  type: ProfileAskType
): ChatMessage[] {
  return [
    ...messages.filter((m) => !isProfileAsk(m)),
    {
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 11),
      type,
      message: "",
      transient: true,
      timestamp: new Date().toISOString(),
    },
  ];
}

/**
 * Whether the messages a turn added end by asking the user to choose (a
 * nudge): a clarifying question, not an answer. Exported for the onboarding
 * tour, which tells the user the assistant has a question for them.
 */
export function isClarifyingTurn(turnMessages: ChatMessage[]): boolean {
  return turnMessages.some((m) => m.type === "nudge");
}

// Whether the messages a turn added amount to an answer. A clarification
// doesn't count. Error messages aren't judged here: tool handlers add
// client-side ones (a geometry fetch that failed, say) to turns whose answer
// still arrived. Only a stream-level failure stops a turn counting;
// sendMessage tracks that.
function isAnsweredTurn(turnMessages: ChatMessage[]): boolean {
  return (
    turnMessages.some((m) => m.type === "assistant") &&
    !isClarifyingTurn(turnMessages)
  );
}

// The backend's `error` node: a stream update it couldn't process, or a
// stream that failed to start. The chat doesn't render it (it carries no
// messages), but the turn it interrupted isn't an answer.
function isErrorNodeLine(rawLine: string): boolean {
  return (JSON.parse(rawLine) as LangChainResponse).node === "error";
}

// Helper function to process stream messages and add them to chat
async function processStreamMessage(
  streamMessage: StreamMessage,
  addMessage: (message: Omit<ChatMessage, "id">) => void,
  addToolStep: (toolData: StreamMessage) => void,
  getPendingTraceId: () => string | null,
  setPendingTraceId: (traceId: string | null) => void,
  attachTraceToLastAssistant: (traceId: string) => boolean,
  getPendingNudge: () => Nudge | null,
  setPendingNudge: (nudge: Nudge | null) => void,
  mergeCitedArticles: (articles: BlogArticle[]) => void,
  setGeneratingInsight: (generating: boolean) => void,
  // False when the turn was sent from another surface (a dashboard): tool
  // results then add their chat cards and leave the map unchanged.
  applyToMap: boolean
) {
  // The agent wrote to a dashboard (created it or added a widget) — refetch
  // it. Keyed on the metadata signal rather than the tool name so new backend
  // dashboard tools work without a dispatch entry here; checked before the
  // type branching because the signal can ride on a tool result, an
  // error-classified message, or the agent narration in the same update.
  // insight_updated (update_insight_display: chart renamed, retyped or
  // remapped) also invalidates dashboards: the dashboard detail cache embeds
  // the expanded insight, so its widgets render stale titles otherwise.
  if (
    streamMessage.msg_type === "dashboard_updated" ||
    streamMessage.msg_type === "insight_updated"
  ) {
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  }
  // Only dashboard_updated can add a chart, so only it can change which
  // dashboards the alerts summary reports.
  if (streamMessage.msg_type === "dashboard_updated") {
    invalidateAlertsSummaries(queryClient);
  }

  // A dashboard write also surfaces a synthetic assistant line plus a
  // navigation card in the thread — the stream carries only the dashboard's
  // id and name, so the card is the user's one affordance to open what the
  // agent just created or changed.
  if (
    streamMessage.msg_type === "dashboard_updated" &&
    streamMessage.dashboard_id &&
    !dashboardCardExistsThisTurn(streamMessage.dashboard_id)
  ) {
    // The signal itself doesn't distinguish a create from a widget add, but
    // the tool result it rides on does. When it rides on agent narration or
    // an error-classified message instead, there is no tool name — default
    // to the "updated" wording.
    const isCreate =
      streamMessage.type === "tool" &&
      streamMessage.name === "create_dashboard";
    addMessage({
      type: "assistant",
      message: isCreate
        ? dashboardCreatedMessage(streamMessage.dashboard_name)
        : dashboardUpdatedMessage(streamMessage.dashboard_name),
      timestamp: streamMessage.timestamp,
    });
    addMessage({
      type: "dashboard-card",
      message: "",
      dashboardId: streamMessage.dashboard_id,
      dashboardName: streamMessage.dashboard_name,
      timestamp: streamMessage.timestamp,
    });
  }

  // Capture standalone trace metadata sent as a separate stream message
  if (streamMessage.type === "other" && streamMessage.name === "trace") {
    if (streamMessage.trace_id) {
      // Try to attach to the latest assistant message without a trace first
      const attached = attachTraceToLastAssistant(streamMessage.trace_id);
      if (!attached) {
        // No assistant yet; remember for the next one
        setPendingTraceId(streamMessage.trace_id);
      }
    }
    return;
  }
  // A pure tool-call turn (AI message with no text). If the agent is about to
  // run generate_insights, flag it so the insight workspace can show its
  // loading state now — before the chart data arrives.
  if (streamMessage.type === "other" && streamMessage.name === "tool_calls") {
    if (streamMessage.tool_calls?.includes("generate_insights")) {
      setGeneratingInsight(true);
    }
    if (streamMessage.tool_calls?.some(isImageryTool)) {
      useChatStore.getState().setImageryUpdating(true);
    }
    return;
  }
  if (streamMessage.type === "error") {
    // A generate_insights error means no chart is coming — clear the loading
    // state so the workspace skeleton doesn't linger while the agent recovers.
    if (streamMessage.name === "generate_insights") {
      setGeneratingInsight(false);
    }
    // Likewise no mosaic is coming — clear the legend's updating state.
    if (isImageryTool(streamMessage.name)) {
      useChatStore.getState().setImageryUpdating(false);
    }
    // Handle timeout errors specifically
    if (streamMessage.name === "timeout") {
      addMessage({
        type: "error",
        message:
          streamMessage.content || "Request timed out. Please try again.",
        timestamp: streamMessage.timestamp,
      });
      showApiError(
        streamMessage.content || "Request timed out. Please try again.",
        { title: "Request Timed Out" }
      );
    } else {
      // Keep the failed step visible in the reasoning timeline either way.
      if (streamMessage.name) {
        addToolStep(streamMessage);
      }
      if (isKnownTool(streamMessage.name)) {
        // No toast: the agent recovers with a follow-up assistant message,
        // so a toast would falsely suggest the chat itself is broken.
        addMessage({
          type: "warning",
          message: getToolErrorMessage(streamMessage.name),
          timestamp: streamMessage.timestamp,
        });
      }
      // Tools outside the display map get no chat warning: their error
      // results are agent guidance (e.g. create_dashboard's "ask the user
      // which area" redirect) or unexpected failures, and in both cases the
      // agent's follow-up text explains the situation to the user.
    }
    // TODO: StreamMessage.type "text" currently represents assistant messages.
    // Consider renaming server-emitted type to "assistant" and updating this
    // branch accordingly, keeping temporary backward compatibility for "text".
  } else if (streamMessage.type === "text" && streamMessage.text) {
    // The agent can narrate ("Let me analyse…") and call generate_insights in
    // the same turn — flag the pending insight so its loading state appears
    // while the chart is computed.
    if (streamMessage.tool_calls?.includes("generate_insights")) {
      setGeneratingInsight(true);
    }
    if (streamMessage.tool_calls?.some(isImageryTool)) {
      useChatStore.getState().setImageryUpdating(true);
    }
    const pending = getPendingTraceId();
    const traceToUse = streamMessage.trace_id || pending || undefined;

    // Consume the most recent generate_insights batch and render it with the
    // assistant text. When the reply contains [Chart N] markers, cards are
    // placed positionally; otherwise (e.g. current staging, which emits chart
    // data but no markers) they are appended after the text. See
    // buildInsightChatMessages for the full contract.
    const pendingWidgets = useInsightStore.getState().consumePendingBatch();
    buildInsightChatMessages(
      streamMessage.text,
      pendingWidgets,
      streamMessage.timestamp,
      traceToUse
    ).forEach(addMessage);
    // Flush any buffered nudge immediately after the assistant message
    const pendingNudge = getPendingNudge();
    if (pendingNudge) {
      addMessage({
        type: "nudge",
        message: "",
        nudge: pendingNudge,
        timestamp: streamMessage.timestamp,
      });
      setPendingNudge(null);
    }
    // Clear pending trace id once used
    if (pending && pending === traceToUse) {
      setPendingTraceId(null);
    }
  } else if (streamMessage.type === "tool") {
    if (streamMessage.cited_articles?.length) {
      mergeCitedArticles(streamMessage.cited_articles);
    }

    // Add tool step to reasoning display
    if (streamMessage.name) {
      addToolStep(streamMessage);
    }

    // Any tool update can carry a nudge (dataset_choice, aoi_choice, ad-hoc
    // send_nudge, …). Buffer it so it renders right after the assistant text
    // that asks the question — the backend guarantees a trailing text turn.
    if (streamMessage.nudge?.options?.length) {
      setPendingNudge(streamMessage.nudge);
    }

    // Special handling for generate_insights tool
    if (streamMessage.name === "generate_insights" && streamMessage.insights) {
      // Non-blocking: do not await tool side-effects. Clear the generating
      // flag in the same microtask that adds the insights, so the workspace
      // swaps skeleton → chart in a single render (no empty flash).
      void Promise.resolve().then(() => {
        generateInsightsTool(streamMessage, addMessage, { applyToMap });
        setGeneratingInsight(false);
      });
      return;
    }
    // Special handling for pick_aoi tool (previously location-tool)
    else if (
      streamMessage.name === "pick_aoi" &&
      (streamMessage.aoi_selection || streamMessage.aoi)
    ) {
      // The agent picked this AOI itself — fold it into the last-sent context
      // so it isn't echoed back as a "new" selection on the next user message.
      // Deferred until pickAoiTool installs the area layer, and keyed from
      // that layer's selection, not the stream's: deriveContext reads the
      // layer, which keeps only the areas whose geometry loaded and is named
      // by selectionLabel. Keyed from the stream, a failed first fetch (or a
      // display_name) would make the next send re-announce the area as a
      // single aoi_selected, replacing the agent's multi-area selection.
      // Non-blocking: geometry fetch can be slow; don't stall stream
      void Promise.resolve()
        .then(() => pickAoiTool(streamMessage, addMessage, { applyToMap }))
        .then((installed) => {
          // Off the map the agent's selection changed but the map did not:
          // mark the slot unknown, so the next message from the map sets the
          // agent's area back to what the map shows.
          if (!applyToMap) {
            useChatStore
              .getState()
              .foldSentContext({ aoi: UNKNOWN_CONTEXT_KEY });
            return;
          }
          if (!installed) return;
          useChatStore.getState().foldSentContext({
            aoi: aoiContextKey(installed.name, installed.aois[0]),
          });
        });
      return;
    }
    // Handling for pick_dataset tool
    else if (streamMessage.name === "pick_dataset") {
      const dataset = streamMessage.dataset as
        | { dataset_id?: number; layers?: { name: string }[] }
        | undefined;
      const datasetId = dataset?.dataset_id;
      // Deferred until after pickDatasetTool applies the resulting map
      // layers (only the selected one of a multi-layer dataset is added) —
      // folding from dataset.layers directly would treat every *declared*
      // layer as active instead of just the one on the map, desyncing from
      // deriveContext's key on the next turn.
      void Promise.resolve()
        .then(() => pickDatasetTool(streamMessage, addMessage, { applyToMap }))
        .then(() => {
          if (!applyToMap) {
            // As for pick_aoi: the map did not change, the agent did.
            useChatStore
              .getState()
              .foldSentContext({ dataset: UNKNOWN_CONTEXT_KEY });
            return;
          }
          if (typeof datasetId !== "number") return;
          const isMultiLayer = (dataset?.layers ?? []).length > 1;
          const activeLayerNames = useMapStore
            .getState()
            .layers.filter(
              (l) =>
                l.datasetId === datasetId &&
                !l.parentLayerId &&
                isLayerActive(l)
            )
            .map((l) => l.name);
          useChatStore.getState().foldSentContext({
            dataset: datasetContextKey(
              datasetId,
              isMultiLayer,
              activeLayerNames
            ),
          });
        });
      return;
    }
    // Handling for pull_data tool
    else if (streamMessage.name === "pull_data") {
      if (applyToMap) {
        void Promise.resolve().then(() => pullDataTool(streamMessage));
      }
      return;
    }
    // Handling for imagery tools: render the imagery mosaic on the map.
    else if (isImageryTool(streamMessage.name)) {
      // Clear the flag in the same microtask that adds the capture, so the
      // legend swaps "Updating mosaic…" → capture in a single render.
      void Promise.resolve().then(async () => {
        // Non-blocking: TileJSON fetch shouldn't stall the stream
        await showImageryTool(streamMessage, addMessage, { applyToMap });
        useChatStore.getState().setImageryUpdating(false);
      });
      return;
    }
    // Handling for show_boundary_layer: show the concessions boundary layer
    // so the user can click a concession to pick it.
    else if (streamMessage.name === "show_boundary_layer") {
      if (applyToMap) showBoundaryLayerTool(streamMessage);
      return;
    }
  }
}

const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  ...initialState,

  // Resets the conversation only. The pinned date range and the layers
  // excluded from context describe the map, and the insights on the map
  // belong to it too, so a new conversation keeps them.
  reset: () => {
    set((state) => ({
      ...initialState,
      dateRange: state.dateRange,
      excludedContextLayerIds: state.excludedContextLayerIds,
    }));
    useInsightStore.getState().consumePendingBatch();
  },

  setDraftPrompt: (text) => set({ draftPrompt: text }),

  takeDraftPrompt: () => {
    const { draftPrompt } = get();
    if (draftPrompt !== null) set({ draftPrompt: null });
    return draftPrompt;
  },

  setDateRange: (range) => set({ dateRange: range }),
  clearDateRange: () => set({ dateRange: null }),

  excludeLayerFromContext: (layerId) =>
    set((state) =>
      state.excludedContextLayerIds.includes(layerId)
        ? state
        : {
            excludedContextLayerIds: [
              ...state.excludedContextLayerIds,
              layerId,
            ],
          }
    ),

  includeLayerInContext: (layerId) =>
    set((state) => ({
      excludedContextLayerIds: state.excludedContextLayerIds.filter(
        (id) => id !== layerId
      ),
    })),

  foldSentContext: (partial) =>
    set((state) => ({
      lastSentContext: { ...state.lastSentContext, ...partial },
    })),

  addMessage: (message) => {
    const newMessage: ChatMessage = {
      ...message,
      id: Date.now().toString() + "-" + Math.random().toString(36).substr(2, 9),
      timestamp: message.timestamp || new Date().toISOString(),
    };

    set((state) => ({
      messages: [...state.messages, newMessage],
    }));
  },

  removeMessage: (messageId) => {
    set((state) => ({
      messages: state.messages.filter((m) => m.id !== messageId),
    }));
  },

  // Front door: the in-chat profile card ("profile-prompt"), or the lighter
  // banner that leads to it in later conversations ("profile-nudge").
  // Transient, and one profile ask at a time: a new ask replaces whichever is
  // still showing, so the banner's "Add details" swaps it for the card.
  // Neither carries data; the card reads its options and GFW prefill from the
  // query cache.
  upsertProfileAsk: (type) => {
    set((state) => ({ messages: withProfileAsk(state.messages, type) }));
  },

  // The analyse nudge is client-side only (never replayed from thread
  // history): at most one is pending at a time, so a new selection replaces
  // any pending nudge instead of stacking. Accepted nudges persist in the
  // thread as a record of the analyses the user ran.
  upsertAnalyseNudge: (suggestion) => {
    const newMessage: ChatMessage = {
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 11),
      type: "analyse-nudge",
      message: "",
      analyseSuggestion: suggestion,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({
      messages: [
        ...state.messages.filter(
          (m) => m.type !== "analyse-nudge" || m.analyseSuggestion?.accepted
        ),
        newMessage,
      ],
    }));
  },

  // Withdraws the pending analyse nudge, keeping accepted ones as history.
  clearPendingAnalyseNudge: () => {
    set((state) =>
      state.messages.some(
        (m) => m.type === "analyse-nudge" && !m.analyseSuggestion?.accepted
      )
        ? {
            messages: state.messages.filter(
              (m) => m.type !== "analyse-nudge" || m.analyseSuggestion?.accepted
            ),
          }
        : state
    );
  },

  acceptAnalyseNudge: (messageId) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId && m.analyseSuggestion
          ? {
              ...m,
              analyseSuggestion: { ...m.analyseSuggestion, accepted: true },
            }
          : m
      ),
    }));
  },

  // Mirrors upsertAnalyseNudge for the direct-analysis "view" nudge: only one
  // pending view-analysis-nudge is kept at a time; accepted ones persist as a
  // record of the analyses the user ran.
  upsertViewAnalysisNudge: (suggestion) => {
    const newMessage: ChatMessage = {
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 11),
      type: "view-analysis-nudge",
      message: "",
      viewAnalysisSuggestion: suggestion,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({
      messages: [
        ...state.messages.filter(
          (m) =>
            m.type !== "view-analysis-nudge" ||
            m.viewAnalysisSuggestion?.accepted
        ),
        newMessage,
      ],
    }));
  },

  acceptViewAnalysisNudge: (messageId) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId && m.viewAnalysisSuggestion
          ? {
              ...m,
              viewAnalysisSuggestion: {
                ...m.viewAnalysisSuggestion,
                accepted: true,
              },
            }
          : m
      ),
    }));
  },

  // Manual counterpart to the stream's dashboard_updated branch: the user
  // created a dashboard directly over REST (create-dashboard nudge or AOI
  // menu), so nothing arrives on the stream to announce it. Appends the same
  // assistant line + navigation card the agent path emits.
  //
  // Unlike that path there is no per-turn dedupe: each manual create is a
  // distinct, user-initiated act and deserves its own card.
  addDashboardCard: (dashboardId, dashboardName) => {
    const timestamp = new Date().toISOString();
    const newId = () =>
      Date.now().toString() + "-" + Math.random().toString(36).slice(2, 11);
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: newId(),
          type: "assistant",
          message: dashboardCreatedMessage(dashboardName),
          timestamp,
        },
        {
          id: newId(),
          type: "dashboard-card",
          message: "",
          dashboardId,
          dashboardName,
          timestamp,
        },
      ],
    }));
  },

  // UI-only create-dashboard nudge: at most one at a time (no accepted state
  // yet), so a new selection always replaces the previous card.
  upsertCreateDashboardNudge: (suggestion) => {
    const newMessage: ChatMessage = {
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 11),
      type: "create-dashboard-nudge",
      message: "",
      createDashboardSuggestion: suggestion,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({
      messages: [
        ...state.messages.filter((m) => m.type !== "create-dashboard-nudge"),
        newMessage,
      ],
    }));
  },

  generateNewThread: () => {
    const threadId = uuidv4();
    set({ currentThreadId: threadId });
    return threadId;
  },

  sendMessage: async (message: string, queryType: QueryType = "query") => {
    const {
      addMessage,
      setLoading,
      setGeneratingInsight,
      currentThreadId,
      generateNewThread,
      addToolStep,
      clearToolSteps,
    } = get();

    // Generate thread ID if this is the first message
    const threadId = currentThreadId || generateNewThread();

    // The surface the user sends from, fixed for the whole turn: only a turn
    // sent on the map may change the map or tell the agent what it shows.
    const onMap = useViewContextStore.getState().viewContext?.page === "map";

    // Derive the full active context from the map layers + selected date range.
    // The chip snapshot records the complete context; ui_context only carries
    // the slots that changed since the last send (the backend is non-idempotent).
    const { layers, geoJsonRegistry } = useMapStore.getState();
    const excludedLayerIds = new Set(get().excludedContextLayerIds);
    const { uiContext, keys, snapshot } = deriveContext(
      layers,
      geoJsonRegistry,
      get().dateRange,
      excludedLayerIds
    );

    // Transient UI messages (e.g. an unanswered profile card) go away once
    // the conversation moves on; for the card that isn't a "Not now".
    if (get().messages.some((m) => m.transient)) {
      set((state) => ({ messages: withoutTransient(state.messages) }));
    }

    // Add user message with a read-only snapshot of the context it was sent
    // with. Off the map no map context is sent, so there is no snapshot.
    addMessage({
      type: "user",
      message,
      ...(onMap && { context: snapshot }),
    });
    // Identifies this turn's messages at the end, even if other messages were
    // removed meanwhile or the thread was reset.
    const userMessageId = get().messages.at(-1)?.id;
    let streamCompleted = false;
    // A stream-level failure: the backend's error node or its timeout. A
    // thrown or aborted stream leaves streamCompleted false instead.
    let streamFailed = false;

    // Clear any previous tool steps and start loading
    clearToolSteps();
    set({ reasoningStartTime: Date.now() });
    setLoading(true);
    // Reset any stale insight-generating flag from a prior turn; it is set
    // true only once this turn's agent announces a generate_insights call.
    setGeneratingInsight(false);
    get().setImageryUpdating(false);

    // Map selections reach the agent only from the map. lastSentContext is
    // left alone off the map, so map changes are announced on the next
    // message sent from the map.
    const ui_context = onMap
      ? diffUiContext(uiContext, keys, get().lastSentContext)
      : {};
    // Record what we're sending so the same context isn't re-announced next
    // turn. Agent picks arriving during the stream fold their slots on top.
    if (onMap) set({ lastSentContext: keys });

    // `?ff=` carries over to the thread URL (`threadHref`), so reading it now
    // matches what the catalog and map show.
    const userType = useAuthStore.getState().userType;
    const viewContext = enrichMapViewContext(
      useViewContextStore.getState().viewContext,
      useMapStore.getState().mapRef,
      useInsightStore.getState(),
      useMapStore.getState().layers
    );
    const ff = chatFeatureFlag(
      useAgentProfileStore.getState().agentProfile,
      userType,
      typeof window !== "undefined" &&
        isFeatureEnabled(
          new URLSearchParams(window.location.search),
          NET_FLUX_FEATURE_FLAG
        )
    );
    const prompt: ChatPrompt = {
      query: message,
      query_type: queryType,
      thread_id: threadId,
      ...(ff && { ff }),
    };

    // Set up abort controller for client-side timeout and user cancellation
    const abortController = new AbortController();
    set({ abortController });
    const timeoutId = setTimeout(() => {
      console.log(
        "CLIENT TIMEOUT: Request exceeded 5 minutes 10 seconds - aborting request"
      );
      abortController.abort();
    }, 310000); // 5 minutes 10 seconds (slightly longer than server timeout)

    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...prompt,
          ...(Object.keys(ui_context).length > 0 && { ui_context }),
          // Ambient surface snapshot (map vs dashboard) — lets the backend
          // scope "here"/"this dashboard" per turn. See viewContextStore.
          ...(viewContext && { view_context: viewContext }),
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const error = new Error("Failed to send message");
        (error as Error & { status?: number }).status = response.status;
        throw error;
      }

      if (!response.body) {
        throw new Error("No response body received");
      }

      // Update prompt usage from response headers (case-insensitive)
      useAuthStore.getState().setUsageFromHeaders(response.headers);

      const reader = response.body.getReader();
      let pendingNudge: Nudge | null = null;

      await readDataStream({
        abortController,
        reader,
        onData: async (data, isFinal) => {
          console.log("API Stream message:", data);
          try {
            if (isErrorNodeLine(data)) streamFailed = true;
            const streamMessage = parseLangChainLine(data);
            if (!streamMessage) {
              console.log("Unhandled LangChain message:", data);
              return;
            }
            if (
              streamMessage.type === "error" &&
              streamMessage.name === "timeout"
            ) {
              streamFailed = true;
            }
            await processStreamMessage(
              streamMessage,
              addMessage,
              addToolStep,
              () => get().pendingTraceId,
              (traceId) => set({ pendingTraceId: traceId }),
              (traceId: string) => {
                let attached = false;
                set((state) => {
                  for (let i = state.messages.length - 1; i >= 0; i--) {
                    const m = state.messages[i];
                    if (m.type === "assistant" && !m.traceId) {
                      state.messages[i] = { ...m, traceId };
                      attached = true;
                      break;
                    }
                  }
                  return state;
                });
                return attached;
              },
              () => pendingNudge,
              (nudge) => {
                pendingNudge = nudge;
              },
              get().mergeCitedArticles,
              setGeneratingInsight,
              onMap
            );
          } catch (err) {
            if (isFinal) {
              console.error(
                "Failed to parse final LangChain message",
                data,
                err
              );
            } else {
              console.error("Failed to parse LangChain message", data, err);
            }
          }
        },
      });

      // Safety net: the backend guarantees a plain-text assistant turn after
      // every nudge, but if that final turn was dropped or errored, flush the
      // buffered nudge at stream end so the options still render.
      if (pendingNudge) {
        addMessage({
          type: "nudge",
          message: "",
          nudge: pendingNudge,
          timestamp: new Date().toISOString(),
        });
        pendingNudge = null;
      }

      const { done: readerDone } = await reader.read();
      // Log why the loop ended
      if (readerDone) {
        console.log("FRONTEND: Stream ended normally (readerDone = true)");
      } else if (abortController.signal.aborted) {
        console.log("FRONTEND: Stream ended due to abort signal");
      }
      // readDataStream stops quietly (no throw) when aborted between reads.
      streamCompleted = !abortController.signal.aborted;
    } catch (error) {
      console.error("Error sending message:", error);

      // Check if error was due to abort (user cancel or timeout)
      // cancelRequest() nulls abortController before aborting, so null here means user cancel
      if (error instanceof Error && error.name === "AbortError") {
        const wasUserCancel = get().abortController === null;
        if (wasUserCancel) {
          console.log("FRONTEND: Request cancelled by user");
          // A user-initiated stop is not a failure — render a neutral status
          // (no red alert), not the red error treatment.
          addMessage({
            type: "stopped",
            message: "Response stopped",
          });
        } else {
          console.log("FRONTEND: Request aborted due to timeout");
          addMessage({
            type: "error",
            message:
              "The request timed out on the client side. This might be due to a complex query or server load. Please try again or rephrase your question.",
          });
          showApiError(
            "The request timed out on the client side. This might be due to a complex query or server load. Please try again or rephrase your question.",
            { title: "Client Timeout" }
          );
        }
      } else if (
        error instanceof TypeError &&
        error.message.includes("network")
      ) {
        addMessage({
          type: "error",
          message:
            "Unable to connect to the server. Please check your internet connection and try again.",
        });
        showApiError(
          "Unable to connect to the server. Please check your internet connection and try again.",
          { title: "Network Error" }
        );
      } else if (
        error instanceof Error &&
        error.message.includes("Failed to fetch")
      ) {
        addMessage({
          type: "error",
          message:
            "Network request failed. Please check your connection and try again.",
        });
        showApiError("Network request failed. Please try again.", {
          title: "Network Request Failed",
        });
      } else if (
        error instanceof Error &&
        (error as Error & { status?: number }).status &&
        (error as Error & { status?: number }).status! >= 400 &&
        (error as Error & { status?: number }).status! < 500
      ) {
        addMessage({
          type: "error",
          message:
            "The service is currently unavailable. Please try again later.",
        });
        showServiceUnavailableError();
      } else {
        addMessage({
          type: "error",
          message:
            "Sorry, there was an error processing your request. Please try again.",
        });
        showError(
          "Sorry, there was an error processing your request. Please try again."
        );
      }
    } finally {
      clearTimeout(timeoutId);
      set({ abortController: null });

      // Attach tool steps to the user message before clearing loading state
      const { attachToolStepsToLastUserMessage } = get();
      attachToolStepsToLastUserMessage();

      setLoading(false);
      // Safety net: clear the tool-in-flight flags in case generate_insights /
      // show_imagery was announced but never produced a result (error, abort,
      // timeout).
      setGeneratingInsight(false);
      get().setImageryUpdating(false);

      if (streamCompleted && !streamFailed) {
        const messages = get().messages;
        const userIndex = messages.findIndex((m) => m.id === userMessageId);
        if (userIndex !== -1 && isAnsweredTurn(messages.slice(userIndex + 1))) {
          set((state) => ({
            completedAnswers: state.completedAnswers + 1,
            lastAnsweredQuestionId: userMessageId,
          }));
        }
      }

      queryClient.invalidateQueries({ queryKey: ["threads"] });
      return { isNew: !currentThreadId, id: threadId };
    }
  },

  setLoading: (loading) => set({ isLoading: loading }),

  setGeneratingInsight: (generating) =>
    set({ isGeneratingInsight: generating }),

  setImageryUpdating: (updating) => set({ isImageryUpdating: updating }),

  cancelRequest: () => {
    const controller = get().abortController;
    set({ abortController: null });
    controller?.abort();
  },

  addToolStep: (toolData: StreamMessage) => {
    set((state) => ({
      toolSteps: [
        ...state.toolSteps,
        {
          name: toolData.name || "unknown",
          ...(toolData.type === "error" ? { status: "error" as const } : {}),
          content: toolData.content,
          dataset: toolData.dataset,
          insights: toolData.insights,
          charts_data: toolData.charts_data,
          codeact_parts: toolData.codeact_parts,
          source_urls: toolData.source_urls,
          aoi: toolData.aoi,
          timestamp: toolData.timestamp,
        },
      ],
    }));
  },

  clearToolSteps: () => set({ toolSteps: [] }),

  attachToolStepsToLastUserMessage: (durationOverride?: number) => {
    set((state) => {
      if (state.toolSteps.length === 0) return state;

      // Find the last user message
      const messages = [...state.messages];
      let duration: number;

      if (durationOverride !== undefined) {
        duration = durationOverride;
      } else if (state.reasoningStartTime) {
        duration = (Date.now() - state.reasoningStartTime) / 1000;
      } else {
        duration = 0;
      }

      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].type === "user") {
          // Attach current tool steps and duration to this message
          messages[i] = {
            ...messages[i],
            toolSteps: [...state.toolSteps],
            reasoningDuration: duration,
          };
          break;
        }
      }
      return { messages, reasoningStartTime: null };
    });
  },

  mergeCitedArticles: (articles) => {
    set((state) => ({
      citedArticlesBySlug: mergeCitedArticlesIntoMap(
        state.citedArticlesBySlug,
        articles
      ),
    }));
  },

  fetchThread: async (threadId: string, abort?: AbortController) => {
    const {
      setLoading,
      setGeneratingInsight,
      addMessage,
      addToolStep,
      clearToolSteps,
      mergeCitedArticles,
    } = get();

    // Clear any previous tool steps and start loading
    clearToolSteps();
    set({ reasoningStartTime: Date.now(), citedArticlesBySlug: {} });
    setLoading(true);
    setGeneratingInsight(false);
    // Set up abort controller for client-side timeout
    const abortController = abort || new AbortController();
    const timeoutId = setTimeout(() => {
      console.log(
        "CLIENT TIMEOUT: Request exceeded 5 minutes 10 seconds - aborting request"
      );
      abortController.abort();
    }, 310000); // 5 minutes 10 seconds (slightly longer than server timeout)

    try {
      const response = await apiFetch(`/api/threads/${threadId}`, {
        signal: abortController.signal,
      });

      if (!response.ok) {
        const error = new Error("Failed to fetch thread");
        (error as Error & { status?: number }).status = response.status;
        throw error;
      }

      if (!response.body) {
        throw new Error("No response body received");
      }

      const reader = response.body.getReader();
      let pendingNudgeThread: Nudge | null = null;

      await readDataStream({
        abortController,
        reader,
        onData: async (data, isFinal) => {
          try {
            const streamMessage = parseLangChainLine(data);
            if (!streamMessage) {
              console.log("Unhandled LangChain message:", data);
              return;
            }

            if (streamMessage.type === "human") {
              // Flush accumulated tool steps for the previous user message,
              // computing duration from the tool steps' own timestamps
              const currentToolSteps = get().toolSteps;
              if (currentToolSteps.length > 0) {
                const first = new Date(currentToolSteps[0].timestamp).getTime();
                const last = new Date(
                  currentToolSteps[currentToolSteps.length - 1].timestamp
                ).getTime();
                const historicalDuration =
                  isNaN(first) || isNaN(last) ? 0 : (last - first) / 1000;
                get().attachToolStepsToLastUserMessage(historicalDuration);
                get().clearToolSteps();
              }

              // A replay never changes the map: the chips come from what the
              // backend stored with this message.
              const context = humanLineContext(streamMessage);
              addMessage({
                type: "user",
                message: streamMessage.text!,
                ...(Object.keys(context).length > 0 && { context }),
                timestamp: streamMessage.timestamp,
              });

              return;
            }
            await processStreamMessage(
              streamMessage,
              addMessage,
              addToolStep,
              () => get().pendingTraceId,
              (traceId) => set({ pendingTraceId: traceId }),
              (traceId: string) => {
                let attached = false;
                set((state) => {
                  for (let i = state.messages.length - 1; i >= 0; i--) {
                    const m = state.messages[i];
                    if (m.type === "assistant" && !m.traceId) {
                      state.messages[i] = { ...m, traceId };
                      attached = true;
                      break;
                    }
                  }
                  return state;
                });
                return attached;
              },
              () => pendingNudgeThread,
              (nudge) => {
                pendingNudgeThread = nudge;
              },
              mergeCitedArticles,
              setGeneratingInsight,
              // A replay fills the chat only; it never changes the map.
              false
            );
          } catch (err) {
            if (isFinal) {
              console.error(
                "Failed to parse final LangChain message",
                data,
                err
              );
            } else {
              console.error("Failed to parse LangChain message", data, err);
            }
          }
        },
      });

      // Safety net mirroring sendMessage: flush a nudge whose trailing
      // assistant text never arrived (dropped/errored final turn).
      if (pendingNudgeThread) {
        addMessage({
          type: "nudge",
          message: "",
          nudge: pendingNudgeThread,
          timestamp: new Date().toISOString(),
        });
        pendingNudgeThread = null;
      }

      const { done: readerDone } = await reader.read();
      if (readerDone) {
        console.log("FRONTEND: Stream ended normally (readerDone = true)");
      } else if (abortController.signal.aborted) {
        console.log("FRONTEND: Stream ended due to abort signal");
      }
    } catch (error) {
      if (abortController.signal.aborted) {
        console.log("FRONTEND: Stream ended due to abort signal");
      } else {
        console.error("Error sending message:", error);
        const status = (error as Error & { status?: number }).status;
        if (status && status >= 500) {
          showApiError("Server error while loading thread.", {
            title: "Server Error",
          });
        } else if (status && status >= 400 && status < 500) {
          showApiError("Unable to load thread.", {
            title: "Request Error",
          });
        } else if (
          error instanceof TypeError &&
          error.message.toLowerCase().includes("network")
        ) {
          showApiError("Network error. Please check your connection.", {
            title: "Network Error",
          });
        } else {
          showError("Unexpected error while loading thread.");
        }
      }
    } finally {
      clearTimeout(timeoutId);

      // Strict Mode / navigation cleanup aborts the in-flight fetch. Do not mark
      // the thread as loaded or seed context from a partial replay.
      if (!abortController.signal.aborted) {
        set({ currentThreadId: threadId });

        // The thread's own selection is not known here and the map was not
        // rebuilt from it, so the first message from the map announces the
        // whole map, and clears what the map does not have.
        set({ lastSentContext: unknownContextKeys() });

        // Flush any remaining tool steps for the last user message
        const finalToolSteps = get().toolSteps;
        if (finalToolSteps.length > 0) {
          const first = new Date(finalToolSteps[0].timestamp).getTime();
          const last = new Date(
            finalToolSteps[finalToolSteps.length - 1].timestamp
          ).getTime();
          const historicalDuration =
            isNaN(first) || isNaN(last) ? 0 : (last - first) / 1000;
          get().attachToolStepsToLastUserMessage(historicalDuration);
        }
      }

      setLoading(false);
      setGeneratingInsight(false);
      get().setImageryUpdating(false);
    }
  },
}));

export default useChatStore;
