/**
 * The onboarding slice's one way into the app: every import from `@/app/*`
 * and from another feature is in this file, so a change to an app store can
 * break the tour here only (`tests/architecture/onboarding-seam.test.ts`
 * enforces it). It holds the side effects that set the stage for a step,
 * the predicates that tell an action step the user has done the thing, the
 * getters the tour's components read (through `useAppValue`), and the
 * dataset the tour turns on.
 *
 * Plain code, no React. It sits in `api`, the segment for adapters to what
 * lies outside the slice: `lib` must not import app stores (`lib-is-pure`),
 * and `api` must not import the slice's `ui`.
 */
import {
  DATASET_CARD_BY_ID,
  DATASET_IDS,
  NET_FLUX_FEATURE_FLAG,
} from "@/app/constants/datasets";
import { isQuotaExhausted } from "@/app/hooks/usePromptQuota";
import useAuthStore from "@/app/store/authStore";
import useChatStore, { isClarifyingTurn } from "@/app/store/chatStore";
import useInsightStore from "@/app/store/insightStore";
import { isAreaLayer } from "@/app/store/layerManagerSlice";
import useMapStore from "@/app/store/mapStore";
import useSidebarStore from "@/app/store/sidebarStore";
import { showsWorking } from "@/src/entities/insight";
import {
  getDefaultDatasetId,
  seedDefaultDatasetLayer,
} from "@/app/utils/defaultMapLayers";
import { threadHref } from "@/app/utils/threadNavigation";
import {
  cancelRunningAnalyses,
  useSelectionStore,
} from "@/src/features/analysis";
import { isFeatureEnabled } from "@/src/shared/lib/feature-flags";

/** Tree cover loss, the map's default dataset: the one the tour turns on. */
export const TREE_COVER_LOSS_ID = DATASET_IDS.treeCoverLoss;

/** Its catalogue card, whose name and first year the tour's copy states. */
export const TREE_COVER_LOSS_CARD = DATASET_CARD_BY_ID[TREE_COVER_LOSS_ID];

/* ------------------------------------------------------------------ */
/* Side effects                                                        */
/* ------------------------------------------------------------------ */

/** Put a ready-made question in the chat input, for the user to edit and send. */
export function prefillChatInput(text: string): void {
  useChatStore.getState().setDraftPrompt(text);
}

export function closeExplorationPanels(): void {
  const sidebar = useSidebarStore.getState();
  sidebar.setDataCatalogOpen(false);
  sidebar.setAreasPanelOpen(false);
  sidebar.setInsightsPanelOpen(false);
}

function clearSelectionAndCharts(): void {
  // The analysis feature keeps its own copy of the selection; clear it too or
  // the "View analysis" nudge re-offers the old area.
  useSelectionStore.getState().clear();
  // A chart still loading (e.g. the hand-run analysis, left before it
  // finished) would otherwise land on the cleared map, in the next question.
  cancelRunningAnalyses();
  useInsightStore.getState().clearInsights();
}

/**
 * Empty map: no dataset or area layers, no boundary layer, no insights. Used
 * before the hands-on part (the user adds each piece) and again before the
 * chat part (so the old Kenya selection isn't sent as context).
 */
export function clearMap(): void {
  closeExplorationPanels();
  // The Areas panel reopens on its last tab; the tour needs the boundary
  // cards, which only the Boundaries tab lists.
  useSidebarStore.getState().setAreasPanelFilter("boundaries");
  // Likewise the Data Catalog: a category without Tree cover loss hides the
  // row the first step points at.
  useSidebarStore.getState().setCatalogCategory("all");
  const map = useMapStore.getState();
  // Clear layers, area geometry, the map's analysis selection and any drawing
  // mode, and show the whole world. setSelectAreaLayer resets the opacity.
  useMapStore.setState({ layers: [], geoJsonRegistry: [] });
  map.clearAnalysis();
  map.clearSelectionMode();
  map.mapRef?.getMap().flyTo({ center: [15, -10], zoom: 2 });
  map.setSelectAreaLayer(null);
  clearSelectionAndCharts();
}

/**
 * Takes the areas and charts off the map but keeps the dataset, before the
 * chat question: its dataset tag shows what goes with a question, while the
 * place comes from what the user types (an old Kenya tag would contradict a
 * changed place). The offers for the old area go too (Generate … Insight,
 * Create Dashboard for …): they would offer a place no longer on the map.
 */
export function clearAreasAndCharts(): void {
  closeExplorationPanels();
  const map = useMapStore.getState();
  for (const layer of map.layers.filter(isAreaLayer)) {
    map.removeLayer(layer.id);
  }
  map.clearAnalysis();
  clearSelectionAndCharts();
  withdrawPendingAreaOffers();
}

// Accepted nudges stay: they record what the user ran. A create-dashboard
// nudge has no `accepted` flag (acceptance is derived from the dashboards
// query), so every one is an offer.
function withdrawPendingAreaOffers(): void {
  const chat = useChatStore.getState();
  for (const m of chat.messages) {
    const pending =
      (m.type === "analyse-nudge" && !m.analyseSuggestion?.accepted) ||
      (m.type === "view-analysis-nudge" &&
        !m.viewAnalysisSuggestion?.accepted) ||
      m.type === "create-dashboard-nudge";
    if (pending) chat.removeMessage(m.id);
  }
}

/**
 * Put back what a fresh /app shows (default dataset + admin boundaries) if
 * the tour left the map empty, e.g. when skipped midway.
 */
export function restoreMapDefaults(): void {
  const map = useMapStore.getState();
  if (map.selectAreaLayer === null)
    map.setSelectAreaLayer(useMapStore.getInitialState().selectAreaLayer);
  const params = new URLSearchParams(window.location.search);
  seedDefaultDatasetLayer(
    getDefaultDatasetId(isFeatureEnabled(params, NET_FLUX_FEATURE_FLAG))
  );
}

export function openDataCatalog(): void {
  const sidebar = useSidebarStore.getState();
  sidebar.setCatalogCategory("all");
  sidebar.setDataCatalogOpen(true);
}

/** Opens the Areas panel on Boundaries, the tab the tour's steps describe. */
export function openAreasPanel(): void {
  useSidebarStore.getState().openAreasPanel("boundaries");
}

/** Shows a dataset on the map, unless one already shows. */
export function showDatasetOnMap(datasetId: number): void {
  seedDefaultDatasetLayer(datasetId);
}

/* ------------------------------------------------------------------ */
/* Predicates (polled by action steps)                                 */
/* ------------------------------------------------------------------ */

export const isDataCatalogOpen = () =>
  useSidebarStore.getState().dataCatalogOpen;

export const isAreasPanelOpen = () => useSidebarStore.getState().areasPanelOpen;

export const isDatasetOnMap = (datasetId: number) => () =>
  useMapStore
    .getState()
    .layers.some((l) => l.datasetId === datasetId && !l.parentLayerId);

export const hasSelectedArea = () =>
  useMapStore.getState().layers.some((l) => isAreaLayer(l) && l.visible);

export const hasAcceptedViewAnalysis = () =>
  useChatStore
    .getState()
    .messages.some(
      (m) =>
        m.type === "view-analysis-nudge" && m.viewAnalysisSuggestion?.accepted
    );

// Only the user's questions, which a conversation never removes. The whole
// list would make a shifting baseline: sending drops a transient profile ask
// and a pending nudge can be withdrawn, either of which moves the next
// message below a baseline counted while it was there.
const trackedMessages = () =>
  useChatStore.getState().messages.filter((m) => m.type === "user");

/** The baseline for the `...Since` predicates. */
export const chatMessageCount = () => trackedMessages().length;

export const insightCount = () => useInsightStore.getState().insights.length;

export const isChatLoading = () => useChatStore.getState().isLoading;

/** A chart is being made (the insight workspace shows its skeleton). */
export const isGeneratingInsight = () =>
  useChatStore.getState().isGeneratingInsight;

/** Answers finished in this conversation: the baseline for `noAnswerSince`. */
export const answeredCount = () => useChatStore.getState().completedAnswers;

/** A user message was sent since `baseline` (from `chatMessageCount`). */
export const sentMessageSince = (baseline: number) =>
  chatMessageCount() > baseline;

/** The request started after `baseline` has finished streaming. */
export const chatSettledSince = (baseline: number) =>
  !isChatLoading() && sentMessageSince(baseline);

/**
 * The latest user question got a counted answer: the chat store records which
 * question its last answer belongs to (`lastAnsweredQuestionId`).
 */
export const latestQuestionAnswered = () => {
  const { messages, lastAnsweredQuestionId } = useChatStore.getState();
  const question = messages.findLast((m) => m.type === "user");
  return question !== undefined && question.id === lastAnsweredQuestionId;
};

/**
 * The latest question finished without an answer: an error, a timeout, or a
 * clarifying question instead. Judged on the latest question, so a follow-up
 * that fails after an earlier answer still counts.
 */
export const latestAnswerFailedSince = (baseline: number) =>
  chatSettledSince(baseline) && !latestQuestionAnswered();

/**
 * No question sent since `baseline` has been answered: the chat settled and
 * the answer count is still `answerBaseline` (from `answeredCount`). Unlike
 * `latestAnswerFailedSince`, an earlier answer's output stays valid after a
 * failed follow-up.
 */
export const noAnswerSince = (baseline: number, answerBaseline: number) =>
  chatSettledSince(baseline) && answeredCount() === answerBaseline;

/**
 * The last question's turn ends by asking the user to choose (a nudge): the
 * assistant asked a question back. The chat store's rule (`isClarifyingTurn`),
 * which is also why `latestAnswerFailedSince` holds for such a turn.
 */
export const lastTurnAsksToChoose = () => {
  const { messages } = useChatStore.getState();
  const question = messages.findLastIndex((m) => m.type === "user");
  return question !== -1 && isClarifyingTurn(messages.slice(question + 1));
};

/** Today's prompts are used up, so the chat input is disabled. */
export const promptsExhausted = () => {
  const { usedPrompts, totalPrompts } = useAuthStore.getState();
  return isQuotaExhausted(usedPrompts, totalPrompts);
};

/**
 * The hand-run chart failed: nothing is loading any more and no chart
 * arrived. Meaningful once the user has accepted View analysis (check
 * `hasAcceptedViewAnalysis` first); accepting starts the load in the same
 * click, so this can't hold in between.
 */
export const handRunChartFailed = () =>
  !isGeneratingInsight() && insightCount() === 0;

/**
 * The chart that leads the map's card (the newest analysis; its charts share
 * one origin) offers Show working: it was made with code the AI wrote. A
 * curated chart has none. Same rule as `WidgetMessage`.
 */
export const leadChartShowsWorking = () => {
  const lead = useInsightStore.getState().insights.at(-1);
  return !!lead && showsWorking(lead);
};

/* ------------------------------------------------------------------ */
/* Getters (read by the tour's components)                             */
/* ------------------------------------------------------------------ */

/** The map has mounted (its MapLibre instance is set). */
export const isMapReady = () => useMapStore.getState().mapRef !== null;

/**
 * The URL of this conversation's thread, null before its first question:
 * where the chat moves a new conversation once its question has a thread.
 */
export const currentThreadHref = (): string | null => {
  const id = useChatStore.getState().currentThreadId;
  return id === null ? null : threadHref(id);
};

/** A question was already sent in this conversation (it has a thread). */
export const isConversationStarted = () => currentThreadHref() !== null;

/** The daily prompt allowance the auth store holds. */
export const dailyPromptQuota = () => useAuthStore.getState().totalPrompts;

// Whether an allowance is a real limit (not unset, not effectively
// unlimited): the header meter's rule.
export { hasLimitedQuota } from "@/app/hooks/usePromptQuota";

/**
 * Calls `onChange` on every change to the stores the getters and the
 * steps' live predicates read (chat, charts, prompt allowance, map), and
 * returns the unsubscribe. The sidebar is left out: action steps poll the
 * panel predicates. The reads it drives run on every change, so keep them
 * cheap.
 */
export function subscribeToApp(onChange: () => void): () => void {
  const stops = [
    useChatStore.subscribe(onChange),
    useInsightStore.subscribe(onChange),
    useAuthStore.subscribe(onChange),
    useMapStore.subscribe(onChange),
  ];
  return () => stops.forEach((stop) => stop());
}
