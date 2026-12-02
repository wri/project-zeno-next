"use client";

import {
  ArrowBendRightUpIcon,
  ChartLineIcon,
  FilePdfIcon,
  MapTrifoldIcon,
  PolygonIcon,
  PrinterIcon,
  SelectionPlusIcon,
  SquaresFourIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";

import {
  CHECKLIST_ITEM_IDS,
  type ChecklistItemId,
  type ChecklistTickedBy,
} from "../../model/onboarding-progress";
import { AREA_ACTION_LABELS } from "@/app/components/AreaActionBar";
import { BOUNDARIES_TAB_LABEL } from "@/app/components/AreasPanel";
import { basemapOptions } from "@/app/components/map/BasemapSelector";
import {
  DATASET_CARD_BY_ID,
  INTEGRATED_ALERTS_DATASET_ID,
} from "@/app/constants/datasets";
import { selectLayerOptions, type LayerId } from "@/app/types/map";
import { ChatContextOptions } from "@/src/shared/ui/ContextButton";
import { viewAnalysisNudgeLabel } from "@/src/features/analysis";
import {
  ADD_TO_DASHBOARD_LABEL,
  createDashboardNudgeLabel,
  openDashboardNudgeLabel,
} from "@/src/features/dashboards";
import {
  acceptedViewAnalysisCount,
  clearAllAreas,
  clearDatasetLayers,
  clearDateRange,
  clearUnchosenAreas,
  closeExplorationPanels,
  dashboardCardIds,
  hasChosenArea,
  hasProtectedAreaOrConcession,
  isDatasetOnMap,
  openAreasPanel,
  openDataCatalog,
  prefillChatInput,
  promptsExhausted,
  showAreaBoundaries,
  showDatasetOnMap,
} from "../app-actions";
import { TOUR_ANCHORS, catalogCardAnchor } from "@/src/shared/lib/tour-anchors";
import {
  BLOCKED_NOTE_TOMORROW,
  DailyPromptsNote,
  Example,
  InlineIcon,
  NO_PROMPTS_TODAY,
  Tip,
  ToggleIcon,
} from "../tour-content";
import { CHECKLIST_NAME } from "../tour-entry";
import { NEXT_LABEL, SKIP_STEP_LABEL } from "../TourPopover";
import { UiLabel } from "../ui-label";
import { anchorTarget } from "../../model/tour";
import type { UiTour, UiTourStep } from "../types";

const ALERTS_NAME =
  DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name;
const ALERTS_VIEW_NUDGE = viewAnalysisNudgeLabel(ALERTS_NAME, "…");
// The basemap picker's Satellite option: Mapbox satellite, with no date.
const SATELLITE_BASEMAP_NAME = basemapOptions.find(
  (o) => o.id === "satellite"
)?.name;
const AREAS_LABEL = ChatContextOptions.area.label;
// Typed so the build fails if the layer the copy names is removed.
const OIL_PALM_LAYER: LayerId = "OIL_PALM";
const OIL_PALM_NAME = selectLayerOptions.find(
  (o) => o.id === OIL_PALM_LAYER
)?.name;

/** Content version of the guides, sent with tour telemetry. */
export const CHECKLIST_TOURS_VERSION = 3;

/** The last step's button: the guide ends, the task is the user's to do. */
export const GUIDE_DONE_LABEL = "OK";

/**
 * The control on a checklist row that ticks a task the app can't see being
 * done. The PDF guide's copy names it too.
 */
export const MANUAL_TICK_LABEL = "I have done this";

const COMPARE_PROMPT =
  "Compare tree cover loss in Kenya and Tanzania between 2015 and 2024.";
const IMAGERY_PROMPT = "Show recent satellite imagery of the Mau Forest";

/** The chat input's send button, as the copy shows it. */
const SEND_ICON = <InlineIcon icon={ArrowBendRightUpIcon} weight="bold" />;

/**
 * The area layers the guide open now took off the map as it opened
 * (`clearUnchosenAreas`, `clearAllAreas`), so its copy says so only when it
 * did. Set by the
 * guide's set-up, which runs before the step renders; one guide runs at a
 * time.
 */
let areasRemoved = 0;

/**
 * The alerts the user had viewed before the alerts guide's last step, so it
 * waits for a new click. Set by that step's set-up.
 */
let alertsViewsBefore = 0;

/**
 * The dashboard cards in the chat as the dashboard guide opened, so its first
 * step waits for a new one. Set by that step's set-up.
 */
let dashboardCardsBefore: ReadonlySet<string> = new Set();

/** "We removed … from the map." as the alerts and dashboard guides say it. */
const removedAreasText = (n: number) => `the ${n === 1 ? "area" : "areas"}`;

function AlertsGuideBody() {
  return (
    <>
      <p>
        {ALERTS_NAME} show recent signs of disturbance to forests and other
        vegetation. They are updated daily.
      </p>
      <p>
        We removed the other datasets
        {areasRemoved > 0 && ` and ${removedAreasText(areasRemoved)}`} from the
        map. Click the toggle <ToggleIcon /> on the <b>{ALERTS_NAME}</b> row.
      </p>
      <Tip>
        An alert shows possible disturbance. It does not prove that forest was
        cleared.
      </Tip>
    </>
  );
}

function DashboardGuideBody() {
  return (
    <>
      <p>A dashboard is a page with charts for one area.</p>
      <p>
        {areasRemoved > 0 &&
          `We removed ${removedAreasText(areasRemoved)} from the map. `}
        Choose an area with a dataset on the map. Then, in the chat, click{" "}
        <InlineIcon icon={SquaresFourIcon} />{" "}
        <b>{createDashboardNudgeLabel("…")}</b>
      </p>
      <p>
        This button creates the dashboard and adds your first chart to it. A
        dashboard card then shows at the end of the chat.
      </p>
      <Tip>
        If the area already has a dashboard, the button says{" "}
        <b>{openDashboardNudgeLabel("…")}</b>.
      </Tip>
    </>
  );
}

function CompareGuideBody() {
  return (
    <>
      <p>Name both places in one question. We have written one for you:</p>
      <Example>{COMPARE_PROMPT}</Example>
      <p>
        {areasRemoved > 0 && (
          <>
            We removed {removedAreasText(areasRemoved)} from the map, so that
            the <UiLabel i18nKey="chat.header.title" /> uses only the places in
            the question.{" "}
          </>
        )}
        Change the places if you like. Then click {SEND_ICON} to send the
        question.
      </p>
      <DailyPromptsNote whenNoneLeft={NO_PROMPTS_TODAY} />
    </>
  );
}

export interface ChecklistItem {
  readonly id: ChecklistItemId;
  readonly label: string;
  /**
   * How the task gets ticked: `detected` from what the app shows (see
   * `checklistEvidence`), `manual` by the user's own word when the app
   * can't see it (the PDF is made in another tab).
   */
  readonly completion: ChecklistTickedBy;
  /** A short guide to where the task starts. It never ticks the task. */
  readonly steps: readonly UiTourStep[];
}

/** Keyed by id, so the compiler catches a missing or unknown item. */
const ITEMS: Record<ChecklistItemId, Omit<ChecklistItem, "id">> = {
  alerts: {
    label: "Check recent alerts for an area",
    completion: "detected",
    // Three steps that each wait for the user's action, then Next: a
    // one-step guide docked on the first press and hid its text.
    steps: [
      {
        id: "alerts-row",
        target: anchorTarget(catalogCardAnchor(INTEGRATED_ALERTS_DATASET_ID)),
        placement: "right",
        // View analysis offers the first dataset on the map: with the default
        // one still there, it would offer that instead of the alerts.
        onEnter: () => {
          clearDatasetLayers();
          areasRemoved = clearUnchosenAreas();
          openDataCatalog();
        },
        onRevisit: openDataCatalog,
        title: `Turn on ${ALERTS_NAME}`,
        body: <AlertsGuideBody />,
        waitFor: isDatasetOnMap(INTEGRATED_ALERTS_DATASET_ID),
        autoAdvance: false,
        hint: `Turn on ${ALERTS_NAME}`,
        readyHint: `${ALERTS_NAME} are on the map. Click ${NEXT_LABEL}.`,
        onSkip: () => showDatasetOnMap(INTEGRATED_ALERTS_DATASET_ID),
      },
      {
        id: "alerts-area",
        // The Areas panel, ringed, with no veil: a click on the map chooses
        // an area too, and the card waits in a corner, clear of the map.
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        veil: false,
        onEnter: () => {
          showAreaBoundaries();
          openAreasPanel();
        },
        onRevisit: openAreasPanel,
        title: "Choose an area",
        body: (
          <>
            <p>Click a country or region on the map.</p>
            <p>
              Or type a place in the search box of this panel, for example{" "}
              <b>Kenya</b>. Then click the toggle <ToggleIcon /> on its row.
            </p>
            <Tip>
              <InlineIcon icon={PolygonIcon} /> <b>{AREAS_LABEL}</b> in the chat
              box opens this panel.
            </Tip>
          </>
        ),
        waitFor: hasChosenArea,
        autoAdvance: false,
        hint: "Click a country on the map, or search for a place",
        readyHint: `Your area is on the map. Click ${NEXT_LABEL}.`,
      },
      {
        id: "alerts-view",
        // Lit once an area with the alerts is chosen; until then the chat,
        // where Areas is.
        target: anchorTarget(TOUR_ANCHORS.viewAnalysisNudge),
        fallback: anchorTarget(TOUR_ANCHORS.chatPanel),
        placement: "right",
        padding: 5,
        onEnter: () => {
          closeExplorationPanels();
          alertsViewsBefore = acceptedViewAnalysisCount(
            INTEGRATED_ALERTS_DATASET_ID
          );
        },
        onRevisit: closeExplorationPanels,
        title: "View the chart",
        body: (
          <>
            <p>
              In the chat, click <InlineIcon icon={ChartLineIcon} />{" "}
              <b>{ALERTS_VIEW_NUDGE}</b>
            </p>
            <p>
              The chart opens on the right. This button does not use any of your
              daily prompts.
            </p>
          </>
        ),
        // Ends once clicked: the chart loads while the user reads, and the
        // checklist ticks the task when it is in.
        waitFor: () =>
          acceptedViewAnalysisCount(INTEGRATED_ALERTS_DATASET_ID) >
          alertsViewsBefore,
        autoAdvance: false,
        hint: `Click ${ALERTS_VIEW_NUDGE}`,
        readyHint: `Your chart opens on the right. Click ${GUIDE_DONE_LABEL}.`,
      },
    ],
  },
  "protected-area": {
    label: "Choose a protected area or concession",
    completion: "detected",
    // Two steps, so the concession route starts from a cleared search box.
    steps: [
      {
        id: "protected-area-search",
        // The whole panel: the search box and its results both need clicks.
        // The arrow and the inner ring point at the search box.
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        focus: anchorTarget(TOUR_ANCHORS.areasSearch),
        placement: "right",
        onEnter: openAreasPanel,
        onRevisit: openAreasPanel,
        title: "Choose a protected area",
        body: (
          <>
            <p>
              Type a protected area&apos;s name in the search box, for example{" "}
              <b>Serengeti</b>. Then click the toggle <ToggleIcon /> on its row.
            </p>
            <Tip>
              To choose a concession instead, click <b>{SKIP_STEP_LABEL}</b>.
            </Tip>
          </>
        ),
        // A protected area or a concession, however it got on the map.
        waitFor: hasProtectedAreaOrConcession,
        autoAdvance: false,
        hint: "Search for Serengeti, then click the toggle on its row",
        readyHint: `Your area is on the map. Click ${NEXT_LABEL}.`,
      },
      {
        id: "concession",
        // The panel, ringed, with no veil: the user zooms in and clicks a
        // concession on the map, and the card waits in a corner.
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        veil: false,
        onEnter: openAreasPanel,
        onRevisit: openAreasPanel,
        title: "Choose a concession",
        body: (
          <>
            <p>
              A concession is land that a company has the right to use, for
              example for oil palm.
            </p>
            <ol>
              <li>
                Delete the text in the search box. The buttons above the list
                come back.
              </li>
              <li>
                Click <b>{BOUNDARIES_TAB_LABEL}</b>, the blue button above the
                list.
              </li>
              <li>
                Click the toggle <ToggleIcon /> on the <b>{OIL_PALM_NAME}</b>{" "}
                row.
              </li>
              <li>Zoom in on the map. Then click a concession.</li>
            </ol>
            <Tip>Concession layers cover some countries only.</Tip>
          </>
        ),
      },
    ],
  },
  "own-area": {
    label: "Draw or upload your own area",
    completion: "detected",
    steps: [
      {
        id: "own-area-tools",
        // The whole panel, not the two buttons: a search left in the box
        // hides them, and the spotlight would find nothing.
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        placement: "right",
        onEnter: openAreasPanel,
        title: "Draw or upload your own area",
        body: (
          <>
            <p>Click a button under the search box:</p>
            <ul>
              <li>
                <InlineIcon icon={SelectionPlusIcon} />{" "}
                <b>{AREA_ACTION_LABELS.draw}</b>: click the map to add points.
                Double-click to finish.
              </li>
              <li>
                <InlineIcon icon={UploadSimpleIcon} />{" "}
                <b>{AREA_ACTION_LABELS.upload}</b>: add a file that contains
                your area.
              </li>
            </ul>
            <Tip>
              If you cannot see the buttons, delete the text in the search box.
            </Tip>
          </>
        ),
      },
    ],
  },
  compare: {
    label: "Compare two places",
    completion: "detected",
    steps: [
      {
        id: "compare-ask",
        target: anchorTarget(TOUR_ANCHORS.chatInput),
        placement: "right",
        // Only the places in the question: areas on the map (also one the
        // user chose) and a date range would go with it as tags.
        onEnter: () => {
          closeExplorationPanels();
          areasRemoved = clearAllAreas();
          clearDateRange();
          prefillChatInput(COMPARE_PROMPT);
        },
        title: "Compare two places",
        body: <CompareGuideBody />,
        // The status says when the task can be done instead.
        blockedIf: promptsExhausted,
        blockedNote: BLOCKED_NOTE_TOMORROW,
      },
    ],
  },
  "dashboard-pdf": {
    label: "Create a dashboard and save it as a PDF",
    completion: "manual",
    // Leaving the map ends a guide, so each step says all there is to do
    // before the user goes to the dashboard and the report.
    steps: [
      {
        id: "dashboard-create",
        // The button shows only once an area with a dataset is on the map, so
        // until then the chat panel is ringed. No veil: the user opens
        // Datasets and Areas, which slide out beside the chat, and works
        // there while the step waits. One padding suits both.
        target: anchorTarget(TOUR_ANCHORS.createDashboardNudge),
        fallback: anchorTarget(TOUR_ANCHORS.chatPanel),
        placement: "right",
        padding: 5,
        veil: false,
        onEnter: () => {
          closeExplorationPanels();
          areasRemoved = clearUnchosenAreas();
          dashboardCardsBefore = new Set(dashboardCardIds());
        },
        title: "Create a dashboard",
        body: <DashboardGuideBody />,
        // A new dashboard card in the chat: the dashboard was created.
        waitFor: () =>
          dashboardCardIds().some((id) => !dashboardCardsBefore.has(id)),
        autoAdvance: false,
        hint: `Choose an area, then click ${createDashboardNudgeLabel("…")}`,
        readyHint: `Your dashboard card is in the chat. Click ${NEXT_LABEL}.`,
      },
      {
        id: "dashboard-open",
        // The newest card (the last match): the one just created. The chat
        // panel when there is none (step 1 skipped).
        target: anchorTarget(TOUR_ANCHORS.dashboardCard),
        fallback: anchorTarget(TOUR_ANCHORS.chatPanel),
        placement: "right",
        padding: 5,
        title: "Open your dashboard",
        body: (
          <>
            <p>
              Clicking the dashboard card opens your dashboard and closes this
              guide. On the dashboard:
            </p>
            <ul>
              <li>
                To add a chart, click <InlineIcon icon={ChartLineIcon} />{" "}
                <b>
                  <UiLabel i18nKey="chat.input.analyses" />
                </b>{" "}
                in the chat box. Then turn on <b>{ADD_TO_DASHBOARD_LABEL}</b> on
                a chart.
              </li>
              <li>
                To save a PDF, click <InlineIcon icon={FilePdfIcon} />{" "}
                <b>
                  <UiLabel i18nKey="dashboards.header.export" />
                </b>{" "}
                at the top. The report opens in a new tab. Click{" "}
                <InlineIcon icon={PrinterIcon} />{" "}
                <b>
                  <UiLabel i18nKey="dashboards.report.savePdf" />
                </b>{" "}
                there, then save the report in the print window.
              </li>
            </ul>
            <p>
              Then go back to the map. In <b>{CHECKLIST_NAME}</b>, click{" "}
              <b>{MANUAL_TICK_LABEL}</b> on this task.
            </p>
          </>
        ),
      },
    ],
  },
  "satellite-imagery": {
    label: "See satellite imagery of a place",
    completion: "detected",
    steps: [
      {
        id: "imagery-ask",
        target: anchorTarget(TOUR_ANCHORS.chatInput),
        placement: "right",
        // Imagery draws below dataset layers, which would cover it.
        onEnter: () => {
          closeExplorationPanels();
          clearDatasetLayers();
          prefillChatInput(IMAGERY_PROMPT);
        },
        title: "See satellite imagery",
        body: (
          <>
            <p>
              We removed the datasets from the map, so that you can see the
              imagery. Change the place in this question if you like:
            </p>
            <Example>{IMAGERY_PROMPT}</Example>
            <p>Then click {SEND_ICON} to send the question.</p>
            <Tip>
              Sentinel-2 imagery covers most of the world. In the Amazon, you
              can also ask for Planet imagery near recent alerts: monthly images
              from September 2020.
            </Tip>
            <Tip>
              To see a satellite basemap without a prompt, click the basemap
              button <InlineIcon icon={MapTrifoldIcon} /> at the bottom left of
              the map. Then click <b>{SATELLITE_BASEMAP_NAME}</b>. It does not
              show when the images were taken, and it does not tick this task.
            </Tip>
            <DailyPromptsNote whenNoneLeft={NO_PROMPTS_TODAY} />
          </>
        ),
        blockedIf: promptsExhausted,
        blockedNote: BLOCKED_NOTE_TOMORROW,
      },
    ],
  },
};

/** The checklist's items, in `CHECKLIST_ITEM_IDS` order. */
export const CHECKLIST_ITEMS: readonly ChecklistItem[] = CHECKLIST_ITEM_IDS.map(
  (id) => ({ id, ...ITEMS[id] })
);

/**
 * A task's guide. It shows where the task starts and leaves the panels it
 * opened open, for the user to carry on. Finishing it ticks nothing: the
 * checklist watcher ticks a task when the app shows it was done, and the
 * user ticks a `manual` task on its checklist row (`MANUAL_TICK_LABEL`).
 */
export function createChecklistTour(item: ChecklistItem): UiTour {
  const last = item.steps.length - 1;
  return {
    id: `checklist-${item.id}`,
    version: CHECKLIST_TOURS_VERSION,
    steps: item.steps.map((s, i) =>
      i === last ? { ...s, ctaLabel: s.ctaLabel ?? GUIDE_DONE_LABEL } : s
    ),
  };
}
