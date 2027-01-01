/**
 * Public API of the `dataset` entity (FSD slice).
 *
 * The dataset the agent picks and the map shows: its layers, parameters and
 * descriptive details, with the catalogue the app ships, its helpers, legend
 * code and cards. Consumers import ONLY from this barrel.
 */
export type {
  DatasetContextLayer,
  DatasetDetails,
  DatasetInfo,
  DatasetLayer,
  DatasetParameter,
  SuggestedDataset,
} from "./model/dataset";
export type {
  ContextLegend,
  DatasetCardInfo,
  LegendInfo,
  LegendParam,
} from "./model/legend";
export * from "./config/datasets";
export { BOUNDARY_LAYER_TEXT } from "./config/dataset-metadata/boundaries";
export { applyPaletteOverride } from "./lib/apply-palette-override";
export {
  datasetCardInfo,
  supportingLayersOf,
  withCardFacts,
} from "./lib/dataset-card-info";
export { datasetMeta } from "./lib/dataset-meta";
export { filterDatasetsByCategory } from "./lib/filter-datasets-by-category";
export { filterDatasetsByFeatureFlag } from "./lib/filter-datasets-by-feature-flag";
export {
  buildParams,
  contextLegendFor,
  defaultDateRangeUrlFor,
  legendSymbology,
  type DateRange,
  type LegendClass,
  type LegendSymbology,
} from "./lib/legend-model";
export { searchDatasets } from "./lib/search-datasets";
export {
  DatasetCatalogResponseSchema,
  DatasetDivergentColorsSchema,
  type DatasetCatalogResponse,
  type DatasetPalette,
} from "./api/schemas";
export { useDatasetsCatalog } from "./api/use-datasets-catalog";
export { DatasetRow, type DatasetRowProps } from "./ui/DatasetRow";
export { DatasetInfoModal, markdownComponents } from "./ui/DatasetInfoModal";
export { default as DatasetCardWidget } from "./ui/DatasetCardWidget";
export { LegendCategorical } from "./ui/legend/LegendCategorical";
export { LegendDivergent } from "./ui/legend/LegendDivergent";
export { LegendSequential } from "./ui/legend/LegendSequential";
export {
  LegendSymbolList,
  type LegendSymbolItem,
} from "./ui/legend/LegendSymbolList";
