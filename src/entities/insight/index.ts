/**
 * Public API of the `insight` entity (FSD slice).
 *
 * The shared business noun produced by analyses and listed by the history
 * browse feature. Consumers import ONLY from this barrel.
 */
export type { Chart } from "./model/chart";
export type {
  AnalysisInputs,
  AnalyzedDataset,
  RecordedAnalysisInputs,
} from "./model/analysis-inputs";
export { soleDataset, toAnalysisInputs } from "./lib/analysis-inputs";
export type {
  InsightRecord,
  InsightVerification,
} from "./model/insight-record";
export { chartsToWidgets } from "./lib/charts-to-widgets";
export { pivotByColorField } from "./lib/pivot-color-field";
export { chartId } from "./lib/chart-id";
export { orderInsightsForPager } from "./lib/order-insights";
export {
  codeActParts,
  isCuratedInsight,
  isCuratedWidget,
  widgetVerification,
} from "./lib/is-curated-insight";
export { showsWorking } from "./lib/shows-working";
export {
  CURATED_COLUMNS,
  curatedColumnLabel,
  curatedTableHeader,
} from "./lib/curated-columns";
export { withCuratedLabels } from "./lib/curated-labels";
export {
  generateInsightTitle,
  insightTitle,
  insightTitleMessage,
} from "./lib/insight-title";
export {
  firstChartTitle,
  resolveInsightTitle,
} from "./lib/resolve-insight-title";
export type {
  CodeActPart,
  CodeActPartType,
  InsightGeneration,
  InsightWidget,
  RawInsightData,
  TableRow,
} from "./model/insight-widget";
export type { ChartColorFields, DivergentColors } from "./model/chart-colors";
