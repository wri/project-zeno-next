// Labels the onboarding tour's copy names. They live here, with one owner, so
// a rename reaches both the component and the tour. The tour must not import
// component modules just to read a string.

/** The Data catalog panel's title. */
export const DATA_CATALOG_LABEL = "Data catalog";

/** The boundary layers' tab in the Areas panel. */
export const BOUNDARIES_TAB_LABEL = "Boundaries";

/** The insight card's header label. */
export const ANALYSIS_CARD_LABEL = "ANALYSIS";

/** The "Generate ... Insight" nudge's button text. */
export const analyseNudgeLabel = (datasetName: string, areaName: string) =>
  `Generate ${datasetName} Insight for ${areaName}`;

/** The "View ... Analysis" nudge's button text. */
export const viewAnalysisNudgeLabel = (datasetName: string, areaName: string) =>
  `View ${datasetName} Analysis for ${areaName}`;

/**
 * The caption's labels: `source` starts a curated caption that names its
 * dataset ("SOURCE: Tree cover loss").
 */
export const INSIGHT_CAPTION_LABELS = {
  source: "SOURCE",
  sourceData: "SOURCE DATA",
  aiAssisted: "AI-ASSISTED",
} as const;

/** The chart card's controls. */
export const WIDGET_CONTROL_LABELS = {
  chart: "Chart",
  table: "Table",
  fullScreen: "Full-screen",
  showWorking: "Show working",
} as const;

/** The toggle that shows what an analysis used. */
export const WHAT_WAS_ANALYZED_LABEL = "What was analyzed";

/** The widget download menu button's text. */
export const DOWNLOAD_LABEL = "Download";

/** The download menu's instant items' default names. */
export const DOWNLOAD_ITEM_LABELS = {
  csv: "Data (CSV)",
  image: "Chart image (PNG)",
} as const;
