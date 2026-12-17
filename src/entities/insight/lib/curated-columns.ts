import { i18n, type MessageKey } from "@/src/shared/lib/i18n";

/**
 * What each column of a curated chart is called. The backend's chart
 * generators (project-zeno `src/api/services/charts/`) name the columns, and
 * the same key serves as axis, series and table header. An AI-assisted chart
 * names its own columns, so only a curated widget reads this table.
 */
export const CURATED_COLUMNS: Readonly<Record<string, MessageKey | undefined>> =
  {
    tree_cover_loss_year: "analysis.column.lossYear",
    tree_cover_gain_period: "analysis.column.gainPeriod",
    year: "analysis.column.year",
    alert_date: "analysis.column.alertDate",
    land_cover_class: "analysis.column.landCoverClass",
    land_cover_class_start: "analysis.column.landCoverClassStart",
    land_cover_class_end: "analysis.column.landCoverClassEnd",
    natural_lands_class: "analysis.column.naturalLandsClass",
    tree_cover_loss_driver: "analysis.column.lossDriver",
    flux: "analysis.column.flux",
    cause: "analysis.column.cause",
    name: "analysis.column.name",
    aoi_id: "analysis.column.areaId",
    aoi_type: "analysis.column.areaType",
    gas_type: "analysis.column.gasType",
    crop_type: "analysis.column.cropType",
    area_ha: "analysis.column.area",
    carbon_emissions_MgCO2e: "analysis.column.carbonEmissions",
    carbon_MgCO2e: "analysis.column.carbon",
    emissions_tCO2e: "analysis.column.emissions",
    tree_cover_loss_from_fires_area_ha: "analysis.column.lossFromFires",
    tree_cover_loss_non_fires_area_ha: "analysis.column.lossNonFires",
  };

/** Whether a series is named by its column, and not in words ("DR Congo"). */
export const isColumnKey = (name: string): boolean => name.includes("_");

/**
 * A curated column's name; undefined for a new one. A component passes its own
 * `t`, so that a memo over the name follows the language.
 */
export function curatedColumnLabel(
  column: string,
  t: (key: MessageKey) => string = i18n.t
): string | undefined {
  const key = CURATED_COLUMNS[column];
  return key && t(key);
}

/**
 * Names the headers of a curated chart's table. A series that already reads
 * as words (see `withCuratedLabels`) keeps them; undefined leaves the table
 * to make the key readable.
 */
export const curatedTableHeader =
  (seriesFields: readonly string[] = []) =>
  (column: string): string | undefined =>
    curatedColumnLabel(column) ??
    (seriesFields.includes(column) && !isColumnKey(column)
      ? column
      : undefined);
