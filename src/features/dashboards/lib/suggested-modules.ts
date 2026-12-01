import {
  ChartPieSliceIcon,
  CloudIcon,
  FireIcon,
  GlobeIcon,
  GrainsIcon,
  LeafIcon,
  LogIcon,
  PlantIcon,
  ReadCvLogoIcon,
  ScalesIcon,
  SirenIcon,
  SplitHorizontalIcon,
  TractorIcon,
  TreeIcon,
  type Icon,
} from "@phosphor-icons/react";

import type { MessageKey } from "@/src/shared/lib/i18n";

/**
 * A "Suggested modules" tile that runs one of the backend's curated
 * (deterministic, LLM-free) analyses for the dashboard's area and adds the
 * result as a widget — the same run-then-add path as the Analyses pane's
 * Curated cards, no chat round-trip. `datasetId` is the catalogue dataset the
 * analysis is computed from; the tile resolves the rest (name, chart hint)
 * from the curated catalogue in the analysis slice at render time.
 */
export interface CuratedSuggestedModule {
  kind: "curated";
  id: string;
  /** Catalog key. */
  label: MessageKey;
  icon: Icon;
  datasetId: number;
}

/**
 * A tile that injects a canned prompt into the chat pipeline so the agent
 * does the work — the original MVP approach, kept for the analyses no
 * deterministic generator covers. `promptKind` separates the cards that ask
 * the agent to run an analysis (chart + text block + map) from plain content
 * adds (satellite imagery, summarising the dashboard).
 */
export interface PromptSuggestedModule {
  kind: "prompt";
  id: string;
  /** Catalog key. */
  label: MessageKey;
  icon: Icon;
  /** Catalog key: the prompt follows the UI language, like the sample prompts. */
  prompt: MessageKey;
  promptKind: "analysis" | "action";
}

export type SuggestedModule = CuratedSuggestedModule | PromptSuggestedModule;

/**
 * The lime cards in the "Suggested modules" row (Figma node 1475:4879), in
 * display order: every curated analysis first, in the suite's order (the
 * datasets of `CURATED_ANALYSES` in the analysis slice; the lib test pins the
 * two lists to each other), then the chat-driven tiles. The grey row under
 * them is `SUMMARISE_DASHBOARD_MODULE` plus two cards that are not modules
 * ("Add a text block", "Create new section") and live in the component.
 *
 * A curated tile is only as available as its catalogue entry: the component
 * resolves each `datasetId` against the gated `curatedCatalogue()` and drops
 * the tiles that resolve to nothing, so a flagged or area-restricted analysis
 * (LGMS) needs no second gate here.
 */
export const SUGGESTED_MODULES: readonly SuggestedModule[] = [
  {
    kind: "curated",
    id: "land-cover-distribution",
    label: "dashboards.modules.landCoverDistribution",
    icon: ChartPieSliceIcon,
    datasetId: 1,
  },
  {
    kind: "curated",
    id: "grassland-extent",
    label: "dashboards.modules.grasslandExtent",
    icon: GrainsIcon,
    datasetId: 2,
  },
  {
    kind: "curated",
    id: "natural-lands",
    label: "dashboards.modules.naturalLands",
    icon: LeafIcon,
    datasetId: 3,
  },
  {
    kind: "curated",
    id: "tree-cover-loss",
    label: "dashboards.modules.treeCoverLoss",
    icon: LogIcon,
    datasetId: 4,
  },
  {
    kind: "curated",
    id: "tree-cover-gain",
    label: "dashboards.modules.treeCoverGain",
    icon: PlantIcon,
    datasetId: 5,
  },
  {
    kind: "curated",
    id: "forest-carbon-flux",
    label: "dashboards.modules.forestCarbonFlux",
    icon: CloudIcon,
    datasetId: 6,
  },
  {
    kind: "curated",
    id: "tree-cover-extent",
    label: "dashboards.modules.treeCoverExtent",
    icon: TreeIcon,
    datasetId: 7,
  },
  {
    kind: "curated",
    id: "tree-cover-loss-by-driver",
    label: "dashboards.modules.treeCoverLossByDriver",
    icon: TractorIcon,
    datasetId: 8,
  },
  {
    kind: "curated",
    id: "tree-cover-loss-fires",
    label: "dashboards.modules.treeCoverLossFires",
    icon: FireIcon,
    datasetId: 10,
  },
  {
    kind: "curated",
    id: "deforestation-alerts",
    label: "dashboards.modules.deforestationAlerts",
    icon: SirenIcon,
    datasetId: 11,
  },
  {
    kind: "curated",
    id: "land-ghg-net-flux",
    label: "dashboards.modules.landGhgNetFlux",
    icon: ScalesIcon,
    datasetId: 12,
  },
  {
    kind: "prompt",
    id: "compare-regions",
    label: "dashboards.modules.compareRegions",
    icon: SplitHorizontalIcon,
    prompt: "dashboards.modules.compareRegions.prompt",
    promptKind: "analysis",
  },
  {
    kind: "prompt",
    id: "recent-satellite-imagery",
    label: "dashboards.modules.recentSatelliteImagery",
    icon: GlobeIcon,
    prompt: "dashboards.modules.recentSatelliteImagery.prompt",
    promptKind: "action",
  },
];

/**
 * "Summarize this dashboard" — a prompt card, but a neutral one: it sits in
 * the grey row with the direct dashboard edits ("Add a text block", "Create
 * new section") rather than among the lime analyses, per the footer design
 * (Figma node 3938:11909).
 */
export const SUMMARISE_DASHBOARD_MODULE: PromptSuggestedModule = {
  kind: "prompt",
  id: "summarise-dashboard",
  label: "dashboards.modules.summariseDashboard",
  icon: ReadCvLogoIcon,
  prompt: "dashboards.modules.summariseDashboard.prompt",
  promptKind: "action",
};

export const CURATED_SUGGESTED_MODULES: readonly CuratedSuggestedModule[] =
  SUGGESTED_MODULES.filter(
    (m): m is CuratedSuggestedModule => m.kind === "curated"
  );

export const SUGGESTED_PROMPT_MODULES: readonly PromptSuggestedModule[] =
  SUGGESTED_MODULES.filter(
    (m): m is PromptSuggestedModule => m.kind === "prompt"
  );

/**
 * What a curated tile shows for its analysis on this dashboard. A tile whose
 * analysis is already on the dashboard stays visible but inert (hiding it
 * would reshuffle the row as widgets land and lose the "what is covered"
 * signal); one whose analysis is on its way reads as running.
 */
export type CuratedTileStatus = "idle" | "pending" | "on-dashboard";

export function curatedTileStatus(
  added: boolean,
  pending: boolean
): CuratedTileStatus {
  if (added) return "on-dashboard";
  if (pending) return "pending";
  return "idle";
}
