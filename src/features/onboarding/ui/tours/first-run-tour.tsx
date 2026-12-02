"use client";

import { Link } from "@chakra-ui/react";
import {
  ArrowArcLeftIcon,
  ArrowArcRightIcon,
  ArrowBendRightUpIcon,
  ChartBarIcon,
  ChartLineIcon,
  DownloadSimpleIcon,
  InfoIcon,
  ListIcon,
  MicroscopeIcon,
  PolygonIcon,
  SparkleIcon,
  SquaresFourIcon,
  StackSimpleIcon,
  TableIcon,
  ThumbsDownIcon,
} from "@phosphor-icons/react";

import {
  FIRST_RUN_TOUR_VERSION,
  type TourOutcome,
} from "../../model/onboarding-progress";
import useOnboardingStore from "../../model/onboarding-store";
import { analyseNudgeLabel } from "@/app/components/AnalyseNudge";
import { BOUNDARIES_TAB_LABEL } from "@/app/components/AreasPanel";
import { DATA_CATALOG_LABEL } from "@/app/components/CatalogPanel";
import { ChatContextOptions } from "@/src/shared/ui/ContextButton";
import { INSIGHT_CAPTION_LABELS } from "@/app/components/InsightCaption";
import { ANALYSIS_CARD_LABEL } from "@/app/components/InsightWorkspace";
import { WIDGET_CONTROL_LABELS } from "@/app/components/WidgetMessage";
import { WHAT_WAS_ANALYZED_LABEL } from "@/app/components/widgets/AnalysisParameters";
import {
  DOWNLOAD_ITEM_LABELS,
  DOWNLOAD_LABEL,
} from "@/src/shared/ui/DownloadMenu";
import {
  DATASET_CARD_BY_ID,
  TREE_COVER_LOSS_DATASET_ID,
} from "@/app/constants/datasets";
import { PREVIEW_FEEDBACK_FORM } from "@/src/shared/config/preview-content";
import { viewAnalysisNudgeLabel } from "@/src/features/analysis";
import { createDashboardNudgeLabel } from "@/src/features/dashboards";
import { ENTITY_KINDS } from "@/src/shared/ui/entity-card";
import {
  answerFailedSince,
  answeredCount,
  chatMessageCount,
  chatSettledSince,
  clearAreasAndCharts,
  clearMap,
  closeExplorationPanels,
  handRunChartFailed,
  hasAcceptedViewAnalysis,
  hasSelectedArea,
  insightCount,
  isDataCatalogOpen,
  isDatasetOnMap,
  lastTurnAsksToChoose,
  leadChartShowsWorking,
  openAreasPanel,
  openDataCatalog,
  prefillChatInput,
  promptsExhausted,
  restoreMapDefaults,
  sentMessageSince,
  showDatasetOnMap,
  useAppValue,
} from "../app-actions";
import { TOUR_ANCHORS, catalogCardAnchor } from "@/src/shared/lib/tour-anchors";
import {
  BLOCKED_NOTE_SKIPPABLE,
  DailyPromptsNote,
  Example,
  Ingredients,
  InlineIcon,
  NO_PROMPTS_TODAY,
  SummaryPair,
  Tip,
  ToggleIcon,
} from "../tour-content";
import { FIRST_RUN_TOUR_ID } from "../../model/tour-entry";
import {
  CHECKLIST_NAME,
  OPEN_CHECKLIST_LABEL,
  TAKE_THE_TOUR_LABEL,
} from "../tour-entry";
import { NEXT_LABEL } from "../TourPopover";
import { UiLabel, uiLabelText } from "../ui-label";
import { anchorTarget } from "../../model/tour";
import type { UiTour } from "../types";
import { CHECKLIST_ITEMS } from "./checklist-tours";

// UI labels come from the components that render them, so a rename reaches
// the copy too (checked by tests/architecture/tour-contract.test.ts).
const DATASETS_LABEL = ChatContextOptions.layer.label;
const AREAS_LABEL = ChatContextOptions.area.label;
const TCL_CARD = DATASET_CARD_BY_ID[TREE_COVER_LOSS_DATASET_ID];
const TCL_NAME = TCL_CARD.dataset_name;
const VIEW_NUDGE = viewAnalysisNudgeLabel(TCL_NAME, "…");
const GENERATE_NUDGE = analyseNudgeLabel(TCL_NAME, "…");

/**
 * The step count the welcome states. `tours.test.ts` checks it against the
 * steps, so the welcome can't drift from the tour's real length.
 */
export const FIRST_RUN_STEP_COUNT = 10;

/**
 * How long the welcome says the tour takes, including the wait for the
 * chat answer.
 */
const TOUR_LENGTH = "about 4 minutes";

/**
 * What the answer step says about the wait. From a reviewer's runs on
 * staging (45 to 60 s), not from the code: one place to change it after a
 * timing.
 */
export const ANSWER_WAIT_COPY = "This can take about 1 minute.";

/** The chat half's question. The user is invited to change the place. */
export const CHAT_DEMO_PROMPT =
  "How much tree cover was lost in Kenya between 2015 and 2024?";

/** How to take the tour again: the same sentence at the welcome and the end. */
const TAKE_THE_TOUR_LATER = (
  <>
    To take the tour later, open the menu <InlineIcon icon={ListIcon} /> at the
    top left. Then click <b>{TAKE_THE_TOUR_LABEL}</b>.
  </>
);

/** What Show params lists, the same on the hand-run and the answer's chart. */
const SHOW_PARAMS_TEXT = (
  <>
    <b>{WHAT_WAS_ANALYZED_LABEL}</b> shows the area, dataset, years and, for
    some datasets, the canopy threshold.
  </>
);

/** The chart card's pager, with the icons its two buttons show. */
const MORE_CHARTS_TIP = (
  <>
    If there is more than one chart, click the arrows{" "}
    <InlineIcon icon={ArrowArcLeftIcon} />{" "}
    <InlineIcon icon={ArrowArcRightIcon} /> under the chart.
  </>
);

/** What the × on a tag does, said wherever the copy names it. */
const TAG_REMOVE_TEXT =
  "To take a tag out of the question, click the × on the tag. It stays on the map.";

/**
 * What the chat step says it took off the map: only what was there (a user
 * who skipped the area search had nothing to remove).
 */
function removedFromMapCopy(area: boolean, chart: boolean): string | null {
  const what = [area && "the area", chart && "the chart"].filter(Boolean);
  return what.length ? `We removed ${what.join(" and ")} from the map.` : null;
}

/**
 * The chat question. With no prompts left the chat input is disabled, so
 * the step does not ask the user to send; its status says to skip it.
 */
function AskStepBody({ removed }: { removed: () => string | null }) {
  const noneLeft = useAppValue(promptsExhausted);
  const removedNote = removed();
  if (noneLeft)
    return (
      <>
        {removedNote && <p>{removedNote}</p>}
        <p>{NO_PROMPTS_TODAY}</p>
      </>
    );
  return (
    <>
      <p>
        {removedNote && `${removedNote} `}Now ask in the chat. We have written a
        question for you:
      </p>
      <Example>{CHAT_DEMO_PROMPT}</Example>
      <p>
        Change Kenya to a place you know. Then click{" "}
        <InlineIcon icon={ArrowBendRightUpIcon} weight="bold" /> to send the
        question.
      </p>
      <Tip>
        <InlineIcon icon={SparkleIcon} weight="thin" /> <b>{GENERATE_NUDGE}</b>{" "}
        asks the <UiLabel i18nKey="chat.header.title" /> a set question about
        the dataset and area on the map. Here you write your own question. Both
        use a daily prompt.
      </Tip>
      <Tip>
        Your question also includes the tags at the top of the chat box.{" "}
        {TAG_REMOVE_TEXT}
      </Tip>
      <DailyPromptsNote whenNoneLeft={NO_PROMPTS_TODAY} />
    </>
  );
}

/**
 * The answer step's body: what to check once the answer is in, the question
 * the assistant asked back, or what went wrong when it failed. Re-renders as
 * the answer streams. The status bar says which (and how long the wait is),
 * so the body does not repeat it. The chat stays usable (a press in it docks
 * the step), so a question asked back can be answered now; the status then
 * waits for the new answer.
 */
function AnswerStepBody({
  failed,
  askedBack,
}: {
  failed: () => boolean;
  askedBack: () => boolean;
}) {
  const isFailed = useAppValue(failed);
  const isAskedBack = useAppValue(askedBack);
  if (isAskedBack)
    return (
      <p>
        You can answer the question in the chat now. Then click{" "}
        <b>{NEXT_LABEL}</b>.
      </p>
    );
  if (isFailed)
    return (
      <p>
        Try the question again after the tour, or ask it in a different way.
      </p>
    );
  return (
    <>
      <p>
        The steps the <UiLabel i18nKey="chat.header.title" /> takes show here
        while it works. When the answer is ready, scroll the chat and check it:
      </p>
      <ul>
        <li>
          The card marked <b>{ENTITY_KINDS.dataset.label}</b>: is it the dataset
          you wanted?
        </li>
        <li>
          The written answer: what does the data measure, and what does it not
          measure?
        </li>
        <li>
          The card marked <b>{ENTITY_KINDS.area.label}</b>: is it the area you
          meant?
        </li>
      </ul>
      <Tip>
        Check the sources and the limits of the data before you share a number.
      </Tip>
    </>
  );
}

/**
 * The answer's chart, and how to check it. Show working exists only on a
 * chart made with code the AI wrote; a curated answer gets no such advice.
 * Show working opens a drawer over the map, so it is left for after the
 * tour, although the chart can be clicked (a press in it docks the step).
 */
function AiChartStepBody() {
  const showsWorking = useAppValue(leadChartShowsWorking);
  return (
    <>
      <p>Look at the label at the top of the chart:</p>
      <ul>
        <li>
          <b>{INSIGHT_CAPTION_LABELS.aiAssisted}</b>: the{" "}
          <UiLabel i18nKey="chat.header.title" /> made the chart from your
          question. AI can make mistakes.
        </li>
        <li>
          <b>{INSIGHT_CAPTION_LABELS.source}</b>: the chart comes directly from
          the source data, like the chart you made manually.
        </li>
      </ul>
      {showsWorking ? (
        <p>
          After the tour, click <InlineIcon icon={MicroscopeIcon} />{" "}
          <b>{WIDGET_CONTROL_LABELS.showWorking}</b> to see how the chart was
          made. {SHOW_PARAMS_TEXT}
        </p>
      ) : (
        <p>
          The <UiLabel i18nKey="chat.header.title" /> chose the data for your
          question. The chart comes directly from the source data, so its label
          starts with <b>{INSIGHT_CAPTION_LABELS.source}</b>. {SHOW_PARAMS_TEXT}
        </p>
      )}
      <Tip>{MORE_CHARTS_TIP}</Tip>
    </>
  );
}

/**
 * One chart made manually (dataset → area → View analysis), then the same
 * kind of question asked in the chat, how to check the answer, and a
 * hand-off to the checklist of tasks to try alone.
 *
 * Built per run because the chat steps share a message-count baseline.
 */
export function createFirstRunTour(): UiTour {
  let chatBaseline = 0;
  let answerBaseline = 0;
  let leaveChecklistClosed = false;
  let mapCleared = false;
  let removedFromMap: string | null = null;

  // The hands-on part starts from an empty map, cleared only once the user
  // has pressed "Start the tour": someone who backs out keeps theirs.
  const clearMapOnce = () => {
    if (mapCleared) return;
    clearMap();
    mapCleared = true;
  };

  // The chat half's steps only make sense for a question that was sent and
  // answered. Skipping the question (e.g. no prompts left today) passes them
  // over; a failed answer is explained in the answer step.
  const noQuestion = () => !sentMessageSince(chatBaseline);
  const answerFailed = () => answerFailedSince(chatBaseline, answerBaseline);
  const askedBack = () => answerFailed() && lastTurnAsksToChoose();
  const noAnswer = () => noQuestion() || answerFailed();

  // Finishing ticks nothing: the checklist's tasks are ones the tour doesn't
  // teach, and a finished tour may have had a failed answer.
  const finish = (outcome: TourOutcome) => {
    const store = useOnboardingStore.getState();
    store.recordTourOutcome(outcome);
    // Starting the tour closed the panel; only Open Get started opens it.
    if (outcome === "completed" && !leaveChecklistClosed)
      store.openChecklist("tour_end");
    if (!mapCleared) return;
    closeExplorationPanels();
    restoreMapDefaults();
  };

  return {
    id: FIRST_RUN_TOUR_ID,
    version: FIRST_RUN_TOUR_VERSION,
    onEnd: (completed) => finish(completed ? "completed" : "skipped"),
    steps: [
      {
        id: "welcome",
        eyebrow: `Tour · ${FIRST_RUN_STEP_COUNT} steps, ${TOUR_LENGTH}`,
        title: "Welcome to Global Nature Watch Horizon",
        body: (
          <>
            <p>
              Horizon shows data, charts and maps about nature. A good question
              to the <UiLabel i18nKey="chat.header.title" /> has three parts:
            </p>
            <Ingredients />
            <p>You will try two ways to get a chart:</p>
            <ul>
              <li>
                <b>Manually</b>: choose a dataset and an area. The chart comes
                straight from the source data and uses no prompts.
              </li>
              <li>
                <b>
                  With the <UiLabel i18nKey="chat.header.title" />
                </b>
                : ask in your own words, for comparisons and your own questions.
                Each question uses a daily prompt.
              </li>
            </ul>
            <Tip>{TAKE_THE_TOUR_LATER}</Tip>
          </>
        ),
        ctaLabel: "Start the tour",
        secondary: { label: "Skip the tour", onClick: (end) => end(false) },
      },
      {
        id: "open-catalog",
        target: anchorTarget(TOUR_ANCHORS.datasetsButton),
        placement: "top",
        padding: 5,
        eyebrow: "Your dataset",
        title: `Open the ${DATA_CATALOG_LABEL}`,
        onEnter: clearMapOnce,
        body: (
          <p>
            Click <InlineIcon icon={StackSimpleIcon} /> <b>{DATASETS_LABEL}</b>{" "}
            in the chat box. The <b>{DATA_CATALOG_LABEL}</b> lists all the
            datasets you can show on the map.
          </p>
        ),
        waitFor: isDataCatalogOpen,
        // The user reads what their click did, then moves on with Next.
        autoAdvance: false,
        hint: `Click ${DATASETS_LABEL}`,
        readyHint: `The ${DATA_CATALOG_LABEL} is open. Click ${NEXT_LABEL}.`,
        onSkip: openDataCatalog,
      },
      {
        id: "turn-on-tcl",
        target: anchorTarget(catalogCardAnchor(TREE_COVER_LOSS_DATASET_ID)),
        placement: "right",
        eyebrow: "Your dataset",
        title: `Turn on ${TCL_NAME}`,
        // Its row is in the catalog. Open it here too: the Datasets button
        // toggles, so a second press on step 2 closed it again.
        onEnter: openDataCatalog,
        onRevisit: openDataCatalog,
        body: (
          <>
            <p>
              Click the toggle <ToggleIcon /> on the <b>{TCL_NAME}</b> row. Tree
              cover includes plantations, not only natural forest.
            </p>
            <Tip>
              The <InlineIcon icon={InfoIcon} /> button on each row gives more
              information about that dataset.
            </Tip>
          </>
        ),
        waitFor: isDatasetOnMap(TREE_COVER_LOSS_DATASET_ID),
        // The user sees the layer on the map, then moves on with Next.
        autoAdvance: false,
        hint: `Turn on ${TCL_NAME}`,
        readyHint: `${TCL_NAME} is on the map. Click ${NEXT_LABEL}.`,
        onSkip: () => showDatasetOnMap(TREE_COVER_LOSS_DATASET_ID),
      },
      {
        id: "find-area",
        // The whole panel: the search box and its results both need clicks.
        // The arrow and the inner ring point at the search box.
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        focus: anchorTarget(TOUR_ANCHORS.areasSearch),
        placement: "right",
        eyebrow: "Your area",
        title: "Choose an area",
        // Datasets taught the button; here the tour opens the panel itself.
        onEnter: openAreasPanel,
        onRevisit: openAreasPanel,
        body: (
          <>
            <p>
              <InlineIcon icon={PolygonIcon} /> <b>{AREAS_LABEL}</b> in the chat
              box opens this panel. Type <b>Kenya</b> in the search box at the
              top. Then click the toggle <ToggleIcon /> on the <b>Kenya</b> row.
            </p>
            <Tip>
              You can also click <b>{BOUNDARIES_TAB_LABEL}</b>, the blue button
              above the list, turn on a layer and click an area on the map. Or
              draw or upload your own area.
            </Tip>
          </>
        ),
        waitFor: hasSelectedArea,
        // The user sees the area on the map, then moves on with Next.
        autoAdvance: false,
        hint: "Search for Kenya, then click the toggle on its row",
        readyHint: `Your area is on the map. Click ${NEXT_LABEL}.`,
      },
      {
        id: "view-analysis",
        // Only the nudge, not the chat around it: a question typed in a lit
        // chat input would use one of the user's daily prompts, and this
        // step teaches the way that uses none. The tags the body names stay
        // readable under the veil.
        target: anchorTarget(TOUR_ANCHORS.viewAnalysisNudge),
        placement: "right",
        padding: 5,
        eyebrow: "Your chart",
        title: "View the chart",
        onEnter: closeExplorationPanels,
        onRevisit: closeExplorationPanels,
        body: (
          <>
            <p>
              Your dataset and area now show as tags at the top of the chat box.
              The pink color on the map shows where tree cover was lost each
              year since {TCL_CARD.defaultStartYear}. In the chat, click{" "}
              <InlineIcon icon={ChartLineIcon} /> <b>{VIEW_NUDGE}</b>
            </p>
            <p>
              This button does not use any of your daily prompts: the questions
              you can ask each day.
            </p>
            <Tip>
              <InlineIcon icon={SparkleIcon} weight="thin" />{" "}
              <b>{GENERATE_NUDGE}</b> asks the{" "}
              <UiLabel i18nKey="chat.header.title" /> instead, and uses 1 of
              your daily prompts. <InlineIcon icon={SquaresFourIcon} />{" "}
              <b>{createDashboardNudgeLabel("…")}</b> is one of the{" "}
              {CHECKLIST_NAME} tasks.
            </Tip>
          </>
        ),
        waitFor: hasAcceptedViewAnalysis,
        hint: `Click ${VIEW_NUDGE}`,
        // No area (the search skipped): nothing is offered to analyse.
        skipIf: () => !hasSelectedArea(),
        skipNote: "There is no area on the map.",
      },
      {
        id: "insight",
        // The skeleton carries the same anchor, so the spotlight is on the
        // chart's place while it loads.
        target: anchorTarget(TOUR_ANCHORS.insightWorkspace),
        placement: "left",
        eyebrow: "Your chart",
        title: "Read the chart",
        // Next once the chart is in, not while it loads. A failed analysis
        // shows no chart, so the step is passed over.
        waitFor: () => insightCount() > 0,
        waitsOnApp: true,
        autoAdvance: false,
        hint: "Waiting for your chart.",
        readyHint: `Your chart is ready. Click ${NEXT_LABEL}.`,
        skipIf: () => !hasAcceptedViewAnalysis() || handRunChartFailed(),
        skipNote: () =>
          hasAcceptedViewAnalysis()
            ? "The chart did not load."
            : "There is no chart to read.",
        body: (
          <>
            <p>
              The chart opens in the card marked <b>{ANALYSIS_CARD_LABEL}</b> on
              the right. The label at the top of the chart starts with{" "}
              <b>{INSIGHT_CAPTION_LABELS.source}</b>. This means that the chart
              comes directly from the source data, with no AI.
            </p>
            <ul>
              <li>
                <InlineIcon icon={ChartBarIcon} />{" "}
                <b>{WIDGET_CONTROL_LABELS.chart}</b> and{" "}
                <InlineIcon icon={TableIcon} />{" "}
                <b>{WIDGET_CONTROL_LABELS.table}</b> change the view.{" "}
                <b>{WIDGET_CONTROL_LABELS.fullScreen}</b> makes it bigger.
              </li>
              <li>
                <InlineIcon icon={DownloadSimpleIcon} /> <b>{DOWNLOAD_LABEL}</b>{" "}
                gives you <b>{DOWNLOAD_ITEM_LABELS.csv}</b>, or{" "}
                <b>{DOWNLOAD_ITEM_LABELS.image}</b> in{" "}
                <b>{WIDGET_CONTROL_LABELS.chart}</b> view.
              </li>
              <li>{SHOW_PARAMS_TEXT}</li>
            </ul>
            <Tip>{MORE_CHARTS_TIP}</Tip>
          </>
        ),
      },
      {
        id: "ask-in-chat",
        target: anchorTarget(TOUR_ANCHORS.chatInput),
        placement: "right",
        eyebrow: "Your question",
        title: "Ask in your own words",
        onEnter: () => {
          removedFromMap = removedFromMapCopy(
            hasSelectedArea(),
            insightCount() > 0
          );
          clearAreasAndCharts();
          mapCleared = true;
          chatBaseline = chatMessageCount();
          answerBaseline = answeredCount();
          prefillChatInput(CHAT_DEMO_PROMPT);
        },
        body: <AskStepBody removed={() => removedFromMap} />,
        waitFor: () => sentMessageSince(chatBaseline),
        hint: "Send the question",
        // With no prompts left the input is disabled: the status points at
        // Skip step.
        blockedIf: promptsExhausted,
        blockedNote: BLOCKED_NOTE_SKIPPABLE,
      },
      {
        id: "answer",
        // The whole panel: the answer is often taller than the screen.
        target: anchorTarget(TOUR_ANCHORS.chatPanel),
        placement: "right",
        padding: 4,
        eyebrow: "Your answer",
        title: "Check the answer",
        // Next once the answer is done (or has failed), not while it streams.
        waitFor: () => chatSettledSince(chatBaseline),
        waitsOnApp: true,
        autoAdvance: false,
        // A string, so the name is read in the locale the tour starts in.
        hint: `Waiting for the ${uiLabelText("chat.header.title")}. ${ANSWER_WAIT_COPY}`,
        readyHint: `The answer is ready. Click ${NEXT_LABEL}.`,
        failedIf: answerFailed,
        askedIf: askedBack,
        skipIf: noQuestion,
        skipNote: "There is no question to answer.",
        body: <AnswerStepBody failed={answerFailed} askedBack={askedBack} />,
      },
      {
        id: "ai-chart",
        target: anchorTarget(TOUR_ANCHORS.insightWorkspace),
        placement: "left",
        eyebrow: "Your answer",
        title: "Check the chart",
        // Optional because the copy only makes sense with the chart card on
        // screen: if the card doesn't show, the step is passed over rather
        // than describing a card the user can't see.
        optional: true,
        // No answer, or an answer without a chart: nothing to check here.
        skipIf: () => noAnswer() || insightCount() === 0,
        // The last case: a chart came, but its card never showed.
        skipNote: () =>
          noAnswer()
            ? "There is no chart to check."
            : insightCount() === 0
              ? "The answer has no chart."
              : "The chart did not show on the map.",
        body: <AiChartStepBody />,
      },
      {
        id: "done",
        eyebrow: "Done",
        title: "You are ready to start",
        body: (
          <>
            <p>You know two ways to get a chart:</p>
            <SummaryPair
              items={[
                {
                  title: (
                    <>
                      <StackSimpleIcon /> Manually
                    </>
                  ),
                  text: `${DATASETS_LABEL} → ${AREAS_LABEL} → ${viewAnalysisNudgeLabel("…", "…")}`,
                },
                {
                  title: (
                    <>
                      <SparkleIcon /> With the{" "}
                      <UiLabel i18nKey="chat.header.title" />
                    </>
                  ),
                  text: "Ask with an area, a dataset and a time range",
                },
              ]}
            />
            <p>
              A chart you make manually uses no prompts and comes directly from
              the source data. Use the <UiLabel i18nKey="chat.header.title" />{" "}
              for other questions, such as a comparison.
            </p>
            <p>
              Your next question includes the tags at the top of the chat box.{" "}
              {TAG_REMOVE_TEXT}
            </p>
            <p>
              Next, try <b>{CHECKLIST_NAME}</b>. Click{" "}
              <b>{OPEN_CHECKLIST_LABEL}</b> below, or find it later at the top
              right of the page. It has {CHECKLIST_ITEMS.length} short tasks
              that you do yourself.
            </p>
            <Tip>
              If something does not work, click{" "}
              <InlineIcon icon={ThumbsDownIcon} /> on the answer, or{" "}
              <Link
                href={PREVIEW_FEEDBACK_FORM}
                target="_blank"
                rel="noopener noreferrer"
                color="fg.link"
                textDecoration="underline"
              >
                send us feedback
              </Link>
              . {TAKE_THE_TOUR_LATER}
            </Tip>
          </>
        ),
        ctaLabel: OPEN_CHECKLIST_LABEL,
        secondary: {
          label: "Close",
          onClick: (end) => {
            leaveChecklistClosed = true;
            end(true);
          },
        },
      },
    ],
  };
}
