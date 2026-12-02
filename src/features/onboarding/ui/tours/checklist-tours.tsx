"use client";

import {
  ArrowBendRightUpIcon,
  ChartLineIcon,
  FilePdfIcon,
  PrinterIcon,
  SelectionPlusIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";

import {
  CHECKLIST_ITEM_IDS,
  type ChecklistItemId,
  type ChecklistTickedBy,
} from "../../model/onboarding-progress";
import { AREA_ACTION_LABELS } from "@/app/components/AreaActionBar";
import { BOUNDARIES_TAB_LABEL } from "@/app/components/AreasPanel";
import {
  DATASET_CARD_BY_ID,
  INTEGRATED_ALERTS_DATASET_ID,
} from "@/app/constants/datasets";
import { selectLayerOptions, type LayerId } from "@/app/types/map";
import { viewAnalysisNudgeLabel } from "@/src/features/analysis";
import {
  ADD_TO_DASHBOARD_LABEL,
  createDashboardNudgeLabel,
  openDashboardNudgeLabel,
} from "@/src/features/dashboards";
import {
  clearDatasetLayers,
  clearUnchosenAreas,
  closeExplorationPanels,
  openAreasPanel,
  openDataCatalog,
  prefillChatInput,
  promptsExhausted,
} from "../app-actions";
import { TOUR_ANCHORS, catalogCardAnchor } from "@/src/shared/lib/tour-anchors";
import {
  BLOCKED_NOTE_TOMORROW,
  DailyPromptsNote,
  Example,
  InlineIcon,
  NO_PROMPTS_TODAY,
  Tip,
} from "../tour-content";
import { CHECKLIST_NAME } from "../tour-entry";
import { UiLabel } from "../ui-label";
import { anchorTarget } from "../../model/tour";
import type { UiTour, UiTourStep } from "../types";

const ALERTS_NAME =
  DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name;
// Typed so the build fails if the layer the copy names is removed.
const OIL_PALM_LAYER: LayerId = "OIL_PALM";
const OIL_PALM_NAME = selectLayerOptions.find(
  (o) => o.id === OIL_PALM_LAYER
)?.name;

/** Content version of the guides, sent with tour telemetry. */
export const CHECKLIST_TOURS_VERSION = 2;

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
 * (`clearUnchosenAreas`), so its copy says so only when it did. Set by the
 * guide's set-up, which runs before the step renders; one guide runs at a
 * time.
 */
let areasRemoved = 0;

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
        map. Click the switch on this row. Then choose an area. In the chat,
        click <InlineIcon icon={ChartLineIcon} />{" "}
        <b>{viewAnalysisNudgeLabel(ALERTS_NAME, "…")}</b>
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
        Choose an area with a dataset on the map. In the chat, click{" "}
        <b>{createDashboardNudgeLabel("…")}</b>
      </p>
      <p>
        This button creates the dashboard and adds your first chart to it. A
        dashboard card then shows in the chat.
      </p>
      <Tip>
        If the area already has a dashboard, the button says{" "}
        <b>{openDashboardNudgeLabel("…")}</b>.
      </Tip>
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
        title: "Check recent alerts",
        body: <AlertsGuideBody />,
      },
    ],
  },
  "protected-area": {
    label: "Choose a protected area or concession",
    completion: "detected",
    steps: [
      {
        id: "protected-area-panel",
        target: anchorTarget(TOUR_ANCHORS.areasPanel),
        placement: "right",
        onEnter: openAreasPanel,
        title: "Choose a protected area or concession",
        body: (
          <>
            <p>
              Type a protected area&apos;s name in the search box, for example{" "}
              <b>Serengeti</b>. Then click the switch on its row.
            </p>
            <p>
              A concession is land that a company has the right to use, for
              example for oil palm. To find one, clear the search box. On the{" "}
              <b>{BOUNDARIES_TAB_LABEL}</b> tab, turn on <b>{OIL_PALM_NAME}</b>.
              Zoom in on the map. Click a concession.
            </p>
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
            <Tip>If you cannot see the buttons, clear the search box.</Tip>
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
        onEnter: () => {
          closeExplorationPanels();
          prefillChatInput(COMPARE_PROMPT);
        },
        title: "Compare two places",
        body: (
          <>
            <p>
              Name both places in one question. We have written one for you:
            </p>
            <Example>{COMPARE_PROMPT}</Example>
            <p>
              Change the places if you like. Click the × on any area chip, so
              that the <UiLabel i18nKey="chat.header.title" /> uses only the
              places you type. Then click {SEND_ICON} to send the question.
            </p>
            <DailyPromptsNote whenNoneLeft={NO_PROMPTS_TODAY} />
          </>
        ),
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
        // Only the button: a question typed in a lit chat input would use one
        // of the user's daily prompts. The button shows only once an area
        // with a dataset is on the map, so until then the whole chat is lit,
        // and the user can open Datasets and Areas from the chat box. One
        // padding and side suit both.
        target: anchorTarget(TOUR_ANCHORS.createDashboardNudge),
        fallback: anchorTarget(TOUR_ANCHORS.chatPanel),
        placement: "right",
        padding: 5,
        onEnter: () => {
          closeExplorationPanels();
          areasRemoved = clearUnchosenAreas();
        },
        title: "Create a dashboard",
        body: <DashboardGuideBody />,
      },
      {
        id: "dashboard-pdf",
        // The dashboard page's chat box has the same Analyses button.
        target: anchorTarget(TOUR_ANCHORS.analysesButton),
        placement: "top",
        padding: 5,
        title: "Save the dashboard as a PDF",
        body: (
          <>
            <p>Click the dashboard card in the chat. The dashboard opens.</p>
            <ul>
              <li>
                To add more charts, click <b>{ADD_TO_DASHBOARD_LABEL}</b> on a
                chart in the chat, or in <InlineIcon icon={ChartLineIcon} />{" "}
                <b>
                  <UiLabel i18nKey="chat.input.analyses" />
                </b>
                .
              </li>
              <li>
                Click <InlineIcon icon={FilePdfIcon} />{" "}
                <b>
                  <UiLabel i18nKey="dashboards.header.export" />
                </b>{" "}
                at the top. The report opens in a new tab.
              </li>
              <li>
                Click <InlineIcon icon={PrinterIcon} />{" "}
                <b>
                  <UiLabel i18nKey="dashboards.report.savePdf" />
                </b>
                . In the print window that opens, save the report as a PDF.
              </li>
            </ul>
            <p>
              Then return to the map. In <b>{CHECKLIST_NAME}</b>, click{" "}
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
