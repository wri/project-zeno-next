// English-only labels the onboarding tour's copy names (a translated one is an
// i18n key, which the tour names through `UiLabel`). They live here, with one owner, so
// a rename reaches both the component and the tour. The tour must not import
// component modules just to read a string.

/** The Data catalog panel's title. */
export const DATA_CATALOG_LABEL = "Data catalog";

/** The boundary layers' tab in the Areas panel. */
export const BOUNDARIES_TAB_LABEL = "Boundaries";

/** The "Generate ... Insight" nudge's button text. */
export const analyseNudgeLabel = (datasetName: string, areaName: string) =>
  `Generate ${datasetName} Insight for ${areaName}`;
