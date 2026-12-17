import { i18n, type MessageKey } from "@/src/shared/lib/i18n";

interface LgmsClass {
  label: MessageKey;
  /** For where the label does not fit: the tree's column, the hover tooltip. */
  short?: MessageKey;
  /** What the class measures (the English is the science team's own). */
  description: MessageKey;
}

/**
 * The product's words for each LGMS class, keyed by the raw class id the
 * backend uses in `chart_data` (project-zeno's
 * `src/api/services/charts/lgms.py`): a node `id` in the annual-average tree,
 * and the class of a `{class}_emissions|removals` series field (the time
 * series folds the category roll-up's `cropland_management` back to `cropland`
 * before looking anything up).
 *
 * Both LGMS charts read this table rather than the backend's own labels
 * (`LGMS_CLASS_LABELS`, always English), so a class reads the same in the
 * tree's rows and in the time series' legend and tooltip, in every language.
 * Two English names differ from the backend's: it calls
 * `non_trees_remaining_non_trees` by the transition where the product names
 * the land cover, and `cropland` "Crop management" where the rest of the copy
 * says "Cropland management".
 *
 * Aggregate classes state what they sum rather than describing a measurement,
 * because that is the only thing about them a reader can't see in the chart.
 */
export const LGMS_CLASSES: Readonly<Record<string, LgmsClass | undefined>> = {
  all_land: {
    label: "analysis.flux.class.allLand",
    description: "analysis.flux.classInfo.allLand",
  },
  land_use: {
    label: "analysis.flux.class.landUse",
    description: "analysis.flux.classInfo.landUse",
  },
  agriculture: {
    label: "analysis.flux.class.agriculture",
    description: "analysis.flux.classInfo.agriculture",
  },
  vegetation: {
    label: "analysis.flux.class.vegetation",
    description: "analysis.flux.classInfo.vegetation",
  },
  soil: {
    label: "analysis.flux.class.soil",
    description: "analysis.flux.classInfo.soil",
  },
  cropland: {
    label: "analysis.flux.class.cropland",
    description: "analysis.flux.classInfo.cropland",
  },
  livestock: {
    label: "analysis.flux.class.livestock",
    description: "analysis.flux.classInfo.livestock",
  },
  tree_loss: {
    label: "analysis.flux.class.treeLoss",
    description: "analysis.flux.classInfo.treeLoss",
  },
  tree_gain: {
    label: "analysis.flux.class.treeGain",
    description: "analysis.flux.classInfo.treeGain",
  },
  trees_remaining_trees: {
    label: "analysis.flux.class.treesRemaining",
    short: "analysis.flux.class.short.treesRemaining",
    description: "analysis.flux.classInfo.treesRemaining",
  },
  non_trees_remaining_non_trees: {
    label: "analysis.flux.class.nonTrees",
    description: "analysis.flux.classInfo.nonTrees",
  },
  mineral_soil: {
    label: "analysis.flux.class.mineralSoil",
    description: "analysis.flux.classInfo.mineralSoil",
  },
  organic_soil: {
    label: "analysis.flux.class.organicSoil",
    description: "analysis.flux.classInfo.organicSoil",
  },
};

/**
 * A class's name in the language on show; `fallback` (typically the backend's
 * own label) for a class the table does not know.
 */
export function lgmsClassLabel(classId: string, fallback: string): string {
  const key = LGMS_CLASSES[classId]?.label;
  return key ? i18n.t(key) : fallback;
}

/** A class's abbreviated name, or `fallback` for one that has none. */
export function lgmsClassShortLabel(classId: string, fallback: string): string {
  const key = LGMS_CLASSES[classId]?.short;
  return key ? i18n.t(key) : fallback;
}

/**
 * What a class measures, in the language on show. Null for a class the table
 * does not know: one the backend adds later just shows no info icon.
 */
export function lgmsClassDescription(classId: string): string | null {
  const key = LGMS_CLASSES[classId]?.description;
  return key ? i18n.t(key) : null;
}
