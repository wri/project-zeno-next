/**
 * Public API of the `dataset` entity (FSD slice).
 *
 * The dataset the agent picks and the map shows: its layers, parameters and
 * descriptive details. Types only for now. Consumers import ONLY from this
 * barrel.
 */
export type {
  DatasetContextLayer,
  DatasetDetails,
  DatasetInfo,
  DatasetLayer,
  DatasetParameter,
  SuggestedDataset,
} from "./model/dataset";
