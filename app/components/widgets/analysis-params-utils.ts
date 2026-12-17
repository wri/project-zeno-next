import type { RecordedAnalysisInputs } from "@/src/entities/insight";
import { ParamChipColorScheme } from "@/src/shared/ui/ParamChip";
import { shortDatasetName } from "@/app/constants/datasets";
import { yearParam } from "@/src/shared/lib/format-year-range/format-year-range";
import { i18n } from "@/src/shared/lib/i18n";
import { formatCanopyThreshold } from "@/src/shared/lib/format-canopy-threshold/format-canopy-threshold";

export interface ParamChipData {
  label: string;
  value: string;
  colorScheme: ParamChipColorScheme;
  /** Full text for the hover tooltip when `value` is an abbreviation. */
  tooltip?: string;
  /** Render the value in the label colour too (AREA chips). */
  highlightValue?: boolean;
}

/** An AREA chip, its value coloured like the label. */
export function areaChip(name: string): ParamChipData {
  return {
    label: i18n.t("paramChip.area"),
    value: name,
    colorScheme: "blue",
    highlightValue: true,
  };
}

/** A DATA chip: the short label, with the full dataset name as tooltip. */
export function datasetChip(name: string): ParamChipData {
  return {
    label: i18n.t("paramChip.data"),
    value: shortDatasetName(name),
    colorScheme: "green",
    tooltip: name,
  };
}

/** The params row of a live alerts card: the area, the dataset and the confidence choice on show. */
export function alertsParamChips(
  areaName: string,
  datasetName: string,
  confidence: string
): ParamChipData[] {
  return [
    areaChip(areaName),
    datasetChip(datasetName),
    { label: "CONFIDENCE", value: confidence, colorScheme: "purple" },
  ];
}

/** AREA chips shown before the rest fold into one "+N" chip. */
const AREA_CHIP_LIMIT = 3;

/**
 * The chips for an analysis's recorded inputs: one per distinct area,
 * dataset, canopy threshold and year range. Past `areaLimit` areas, the rest
 * fold into one "+N" chip whose tooltip names them; print passes `Infinity`,
 * since paper has no tooltip.
 */
export function buildChips(
  inputs: RecordedAnalysisInputs,
  areaLimit = AREA_CHIP_LIMIT
): ParamChipData[] {
  const areaNames = inputs.areas.map((area) => area.name);
  const folded = areaNames.slice(areaLimit);
  return [
    ...areaNames.slice(0, areaLimit).map(areaChip),
    ...(folded.length > 0
      ? [{ ...areaChip(`+${folded.length}`), tooltip: folded.join(" · ") }]
      : []),
    ...inputs.datasets.map((dataset) => datasetChip(dataset.name)),
    ...inputs.canopyCover.map(
      (value): ParamChipData => ({
        label: i18n.t("paramChip.canopy"),
        value: formatCanopyThreshold(value),
        colorScheme: "purple",
      })
    ),
    // Shared with the legend so labelling and format stay identical.
    ...inputs.years.map(
      (years): ParamChipData => ({
        ...yearParam(years.start, years.end),
        colorScheme: "purple",
      })
    ),
  ];
}
