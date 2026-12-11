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
export { generateInsightTitle } from "./lib/insight-title";
export type { InsightTitleInput } from "./lib/insight-title";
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
} from "./model/insight-widget";
export type { ChartColorFields, DivergentColors } from "./model/chart-colors";
