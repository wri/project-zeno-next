import type { DatasetInfo } from "@/src/entities/dataset";
import type { MessageKey } from "@/src/shared/lib/i18n";

import {
  LGMS_AGRICULTURE_METADATA,
  LGMS_CROPLAND_METADATA,
  LGMS_LIVESTOCK_METADATA,
  LGMS_LULUCF_METADATA,
  LGMS_NET_FLUX_METADATA,
} from "./lgms-metadata";

const EOAPI_HOST =
  import.meta.env.NEXT_PUBLIC_EOAPI_HOST ||
  "https://eoapi-cache.globalnaturewatch.org/";

/**
 * A legend class label: a catalog key for words, so every locale has it, or
 * literal text for a symbol or number (`<−30`, `>90`) that reads the same in
 * every language, or for a backend category with no key yet.
 */
export type LegendLabel = MessageKey | { text: string };

// UI card config that may omit some DatasetInfo fields; we'll fill defaults
export type DatasetLegendConfig = {
  title: string;
  color: string;
  items?: {
    color: string;
    label?: LegendLabel;
  }[];
  type: "symbol" | "categorical" | "sequential" | "divergent";
  info: string;
  note: string;
  unit?: string | null;
};

/**
 * Thematic groupings used to filter the Data Catalog panel.
 * `all` is virtual (not assigned per card). Datasets on the map are pinned in
 * the panel's own "On map" section rather than a category.
 */
export type DatasetCategoryId =
  | "all"
  | "land-use"
  | "disturbance"
  | "wildfires"
  | "ghg-fluxes"
  | "forests";

/** Chip labels, in display order. Exhaustive, so a label lookup is total. */
export const DATASET_CATEGORY_LABELS: Record<DatasetCategoryId, string> = {
  all: "All datasets",
  forests: "Forests",
  "land-use": "Land use",
  disturbance: "Disturbance",
  wildfires: "Wildfires",
  "ghg-fluxes": "GHG fluxes",
};

export const DATASET_CATEGORIES = (
  Object.keys(DATASET_CATEGORY_LABELS) as DatasetCategoryId[]
).map((id) => ({ id, label: DATASET_CATEGORY_LABELS[id] }));

/** Categories assigned to dataset cards (excludes virtual ones above). */
export type AssignableDatasetCategoryId = Exclude<DatasetCategoryId, "all">;

/**
 * One of a dataset card's primary data layers — only one is on the map at a
 * time.
 * `layers[0]` is a card's own default layer, shown by the card's top-level
 * toggle; `layers[1:]` are "supporting layers" the Data Catalog panel lists
 * in a per-card disclosure section, each with its own info modal — so they
 * carry the same descriptive fields as a standalone `DatasetCardConfig`
 * rather than just a name/tile_url pair.
 */
export type DatasetCardLayer = {
  name: string;
  /** Display title for the supporting-layer row and its info modal. Falls back to `name`. */
  title?: string;
  tile_url: string;
  img?: string;
  cadence?: string;
  resolution?: string;
  geographic_coverage?: string;
  provider?: string;
  summary?: string;
  description?: string;
  cautions?: string;
  citation?: string;
  /** Falls back to the card's top-level `legend` when omitted. */
  legend?: DatasetLegendConfig;
};

export type DatasetCardConfig = {
  dataset_id: number;
  dataset_name: string;
  /**
   * Short label used in compact UI such as analysis-parameter chips, where the
   * full dataset_name is too long. Omit when the full name is already short.
   */
  shortName?: string;
  /** One-line lede shown above the description in the info modal. */
  summary?: string;
  description: string;
  img?: string;
  tile_url?: string;
  /**
   * The dataset's primary layer(s). Most cards omit this and rely on the
   * single `tile_url` above; LGMS declares several, switched between one at
   * a time. When present, this is authoritative and
   * `tile_url` is ignored by layer-building code.
   */
  layers?: DatasetCardLayer[];
  data_layer?: string;
  context_layer?: string | null;
  threshold?: number | null;
  legend?: DatasetLegendConfig;
  cadence?: string;
  resolution?: string;
  geographic_coverage?: string;
  provider?: string;
  methodology?: string;
  cautions?: string;
  citation?: string;
  viewOnly?: boolean;
  /**
   * Gates the card behind a URL feature flag (`?ff=<flag>`): browse surfaces
   * (Data Catalog, layer menu) only list it while the flag is on. The card
   * stays in `DATASET_CARDS` either way, so a layer that is already on the map
   * keeps resolving its legend.
   */
  featureFlag?: string;
  defaultStartYear?: number;
  defaultEndYear?: number;
  /**
   * Set to "days" for daily data: legends then show a DATES chip with full
   * dates, as two ranges in one year would look the same in the default
   * YEAR(S) chip. A flag, not `cadence`, because `cadence` is display text.
   */
  legendPeriod?: "days";
  /**
   * Thematic categories used by the Data Catalog panel filter chips.
   * A dataset may belong to multiple categories (e.g. fire-driven loss is
   * both `disturbance` and `wildfires`).
   */
  categories?: AssignableDatasetCategoryId[];
};

export type VectorStyleSpec = {
  property: string; // feature attribute to key on, e.g. "year"
  coerceToString?: boolean; // wrap in ["to-string", ...] for type-safe match
  colorMap: { value: string | number; color: string }[];
  fallbackColor?: string; // default "transparent" => unstyled
};

export type ContextLayerMetadata = {
  dataset_id: number;
  dataset_name: string;
  context_layer: string | null;
  description: string;
  legend: DatasetLegendConfig;
  vectorStyle?: VectorStyleSpec;
};

/**
 * Intact Forest Landscapes symbology, mirrored from the flagship map's own
 * legend (globalnaturewatch.org) and verified against the published tiles.
 * Researchers review the two side by side, so the swatches have to agree.
 *
 * The dataset is published in epochs — 2000 / 2013 / 2016 / 2020 / 2025 — and
 * each epoch after the first is an area that stopped being intact during it.
 */
const IFL_EXTENT_COLOR = "#5C8C50";
const IFL_REDUCTION_COLORS = {
  "2000-2013": "#8B8B2A",
  "2013-2016": "#6B6B2A",
  "2016-2020": "#4A4A2A",
  "2020-2025": "#2D2D2D",
} as const;

const IFL_REDUCTION_LABELS: Record<
  keyof typeof IFL_REDUCTION_COLORS,
  MessageKey
> = {
  "2000-2013": "datasets.intactForest.legend.reduction2000",
  "2013-2016": "datasets.intactForest.legend.reduction2013",
  "2016-2020": "datasets.intactForest.legend.reduction2016",
  "2020-2025": "datasets.intactForest.legend.reduction2020",
};

const IFL_DESCRIPTION =
  "The Intact Forest Landscapes (IFL) data set identifies unbroken expanses of natural ecosystems within the zone of forest extent that show no signs of significant human activity and are large enough that all native biodiversity, including viable populations of wide-ranging species, could be maintained.";

/**
 * Shared by the standalone card and the context sub-layer: the backend serves
 * both from the same v2025 raster, so one drifting from the other would show
 * the same pixels under two different keys.
 */
const IFL_LEGEND: DatasetLegendConfig = {
  title: "Intact Forest Landscapes (2000-2025)",
  color: IFL_EXTENT_COLOR,
  items: [
    { label: "datasets.intactForest.legend.extent", color: IFL_EXTENT_COLOR },
    ...(
      Object.keys(IFL_REDUCTION_COLORS) as (keyof typeof IFL_REDUCTION_COLORS)[]
    ).map((epoch) => ({
      label: IFL_REDUCTION_LABELS[epoch],
      color: IFL_REDUCTION_COLORS[epoch],
    })),
  ],
  type: "symbol",
  info: "Identifies the world's last remaining unfragmented forest landscapes, large enough to retain all native biodiversity and showing no signs of human alteration.",
  note: "Extent of Intact Forest Landscapes (IFL) in 2000-2025. Global coverage, IFL Mapping Team.",
};

const SBTN_NATURAL_LANDS_TITLE = "SBTN Natural lands (2020)";

const SBTN_NATURAL_LANDS_DESCRIPTION =
  "The SBTN Natural Lands Map v1.1 is a 2020 baseline map of natural and non-natural land covers intended for use by companies setting science-based targets for nature, specifically the SBTN Land target #1: no conversion of natural ecosystems. This map is global with 30m resolution and was made by compiling existing global and regional data including the GLAD Global Land Cover and Change data, ESA WorldCover, and many other land cover and use datasets.";

/**
 * The natural classes (raster values 2-11) of the SBTN Natural Lands Map, as
 * the standalone card's legend lists them (it adds a non-natural row).
 */
const SBTN_NATURAL_CLASSES: { label: MessageKey; color: string }[] = [
  { label: "datasets.naturalLands.legend.naturalForests", color: "#246E24" },
  {
    label: "datasets.naturalLands.legend.naturalPeatForests",
    color: "#093D09",
  },
  { label: "datasets.naturalLands.legend.mangroves", color: "#06A285" },
  { label: "datasets.naturalLands.legend.wetNaturalForests", color: "#589558" },
  {
    label: "datasets.naturalLands.legend.naturalPeatShortVegetation",
    color: "#99991A",
  },
  {
    label: "datasets.naturalLands.legend.naturalShortVegetation",
    color: "#B9B91E",
  },
  {
    label: "datasets.naturalLands.legend.wetNaturalShortVegetation",
    color: "#DBDB7B",
  },
  { label: "datasets.naturalLands.legend.naturalWater", color: "#6BAED6" },
  { label: "datasets.naturalLands.legend.snow", color: "#ACD1E8" },
  { label: "datasets.naturalLands.legend.bare", color: "#FEFECC" },
];

/**
 * Catalogue dataset ids. The names match the `datasets.<name>.*` catalog keys,
 * so a translation is keyed by a stable id, not by its English label.
 */
export const DATASET_IDS = {
  landCover: 1,
  grasslands: 2,
  naturalLands: 3,
  treeCoverLoss: 4, // the map's default dataset
  treeCoverGain: 5,
  forestGhgNetFlux: 6,
  treeCover: 7,
  treeCoverLossDrivers: 8,
  treeCoverLossFires: 10,
  integratedAlerts: 11,
  lgms: 12,
  primaryForest: 100,
  intactForest: 101,
} as const;

/**
 * Legend class keys by the backend palette's category slug (project-zeno
 * `src/agent/datasets/catalog/*.yml`). Once the palette loads,
 * applyPaletteOverride swaps the static rows for the backend's categories, so
 * both must name a class by the same key or the legend changes words mid-view.
 */
const LAND_COVER_LABELS = {
  tree_cover: "datasets.landCover.legend.treeCover",
  short_vegetation: "datasets.landCover.legend.shortVegetation",
  wetland_short_vegetation: "datasets.landCover.legend.wetlandShortVegetation",
  bare_and_sparse_vegetation:
    "datasets.landCover.legend.bareAndSparseVegetation",
  water: "datasets.landCover.legend.water",
  snow_ice: "datasets.landCover.legend.snowIce",
  cropland: "datasets.landCover.legend.cropland",
  cultivated_grasslands: "datasets.landCover.legend.cultivatedGrasslands",
  built_up: "datasets.landCover.legend.builtUp",
} as const satisfies Record<string, MessageKey>;

const DRIVER_LABELS = {
  logging: "datasets.treeCoverLossDrivers.legend.logging",
  shifting_cultivation:
    "datasets.treeCoverLossDrivers.legend.shiftingCultivation",
  wildfire: "datasets.treeCoverLossDrivers.legend.wildfire",
  other_natural_disturbances:
    "datasets.treeCoverLossDrivers.legend.otherNaturalDisturbances",
  settlements_infrastructure:
    "datasets.treeCoverLossDrivers.legend.settlementsInfrastructure",
  hard_commodities: "datasets.treeCoverLossDrivers.legend.hardCommodities",
  permanent_agriculture:
    "datasets.treeCoverLossDrivers.legend.permanentAgriculture",
  unknown: "datasets.treeCoverLossDrivers.legend.unknown",
} as const satisfies Record<string, MessageKey>;

/** Palette category slug → legend class key, per dataset that has categories. */
export const PALETTE_CATEGORY_LABELS: Readonly<
  Record<number, Readonly<Record<string, MessageKey>>>
> = {
  [DATASET_IDS.landCover]: LAND_COVER_LABELS,
  [DATASET_IDS.treeCoverLossDrivers]: DRIVER_LABELS,
};

/**
 * A one-swatch legend for an SBTN context sub-layer. The backend's tile URL
 * paints that filter's classes in this same single `color` (PZB-1515), so the
 * two must change together.
 */
function sbtnSingleClassLayer({
  title,
  label,
  color,
  info,
}: {
  title: string;
  label: MessageKey;
  color: string;
  info: string;
}): ContextLayerMetadata {
  return {
    dataset_id: DATASET_IDS.naturalLands,
    dataset_name: "SBTN Natural Lands Map",
    context_layer: null,
    description: SBTN_NATURAL_LANDS_DESCRIPTION,
    legend: {
      title,
      color,
      items: [{ label, color }],
      type: "symbol",
      note: "From the SBTN Natural Lands Map (2020 baseline). This map may overestimate the extent of natural lands.",
      info,
    },
  };
}

/**
 * The SBTN natural-forest classes (natural forests 2, mangroves 5, wet
 * natural forests 8, natural peat forests 9) as one swatch, under whichever
 * name and explanation a dataset restricts itself by.
 */
function naturalForestLayer({
  label,
  info,
}: {
  label: MessageKey;
  info: string;
}): ContextLayerMetadata {
  return sbtnSingleClassLayer({
    title: "SBTN Natural forest (2020)",
    label,
    color: SBTN_NATURAL_CLASSES[0].color,
    info,
  });
}

// The colour the UMD tiles actually paint (sampled from the published v201901
// PNGs), so the legend matches the map.
const PRIMARY_FOREST_COLOR = "#668636";

export const CONTEXT_LAYER_METADATA: Record<string, ContextLayerMetadata> = {
  primary_forest: {
    dataset_id: DATASET_IDS.primaryForest,
    dataset_name: "Primary Forests",
    context_layer: null as string | null,
    description:
      "Primary forests are among the most biodiverse forests, providing a multitude of ecosystem services, making them crucial to monitor for national land use planning and carbon accounting. This dataset defines primary forests as mature natural humid tropical forest cover that has not been completely cleared and regrown in recent history. Researchers classified Landsat images into primary forest data using a separate algorithm for each region. The dataset maps the extent of primary forests in the global pan-tropical regions in 2001 at 30-meter resolution.",
    legend: {
      title: "Primary Forests (2001)",
      color: PRIMARY_FOREST_COLOR,
      items: [
        {
          label: "datasets.primaryForest.legend.extent",
          color: PRIMARY_FOREST_COLOR,
        },
      ],
      type: "symbol",
      info: "Primary forests are defined as mature natural humid tropical forest cover that has not been completely cleared and regrown in recent history. This layer maps their pan-tropical extent in 2001 and is useful as a baseline for assessing forest integrity and biodiversity value.",
      note: "Extent of primary humid tropical forests in 2001. Pan-tropical coverage at 30m resolution (UMD/GLAD).",
    },
  },
  // Sub-layer rendered beneath Tree Cover Loss. The backend hands this back as
  // the same v2025 raster the standalone card uses, so both share one legend.
  intact_forest: {
    dataset_id: DATASET_IDS.intactForest,
    dataset_name: "Intact Forest Landscapes",
    context_layer: null as string | null,
    description: IFL_DESCRIPTION,
    legend: IFL_LEGEND,
    // Styling for the v2021 *vector* build of the same layer. The backend
    // stopped sending it (project-zeno "remove IFL vector tile for now as it
    // is not supported"), so today only the debug panel's MVT mock exercises
    // this path — it is kept because that build may come back, and because a
    // wrong mapping here is invisible until it does.
    //
    // Each polygon carries the *start* year of the epoch it belongs to, and
    // the surviving extent is stamped with the tileset vintage:
    //
    //   year 2020 -> ifl_2020_buff             (still intact)
    //   year 2000 -> ifl_2013_reduction_buffer (lost 2000-2013)
    //   year 2013 -> ifl_2016_reduction_buffer (lost 2013-2016)
    //   year 2016 -> ifl_2020_reduction_buffer (lost 2016-2020)
    //
    // Reading 2000 as "the 2000 extent" paints the first loss epoch as intact
    // forest and hides the extent altogether, so the mapping is spelled out.
    // v2021 has no 2020-2025 epoch; that class simply never matches here.
    vectorStyle: {
      property: "year",
      coerceToString: true, // tiles may encode the year as number or string
      colorMap: [
        { value: 2020, color: IFL_EXTENT_COLOR },
        { value: 2000, color: IFL_REDUCTION_COLORS["2000-2013"] },
        { value: 2013, color: IFL_REDUCTION_COLORS["2013-2016"] },
        { value: 2016, color: IFL_REDUCTION_COLORS["2016-2020"] },
      ],
      fallbackColor: "transparent", // every other year stays unstyled
    },
  },
  // Sub-layer rendered beneath Integrated alerts when the agent restricts
  // them to natural lands (project-zeno#853): every natural class (raster
  // values 2-11) as one swatch, since the analysis doesn't break them down.
  natural_lands: sbtnSingleClassLayer({
    title: SBTN_NATURAL_LANDS_TITLE,
    label: "datasets.naturalLands.legend.naturalLands",
    color: "#A8DDB5",
    info: 'Alerts are restricted to natural lands in the SBTN Natural Lands Map (2020 baseline). "Natural" means an ecosystem that substantially resembles what would be found without major human impact, including regenerated and secondary ones; plantations, cropland and built areas are excluded.',
  }),
  // Sub-layer rendered beneath Tree cover loss when the agent restricts it to
  // natural forest (project-zeno#853): only the four classes the analysis
  // counts (natural forests 2, mangroves 5, wet natural forests 8, natural peat
  // forests 9), as one swatch in the card's natural-forests colour.
  natural_forest: naturalForestLayer({
    label: "datasets.naturalLands.legend.naturalForest",
    info: "Tree cover loss is restricted to natural forest in the SBTN Natural Lands Map (2020 baseline): natural forests, natural peat forests, mangroves and wet natural forests. Covers loss from 2021 onward; no canopy cover threshold applies.",
  }),
  // The same four classes under the analytics API's own name for its
  // `land_filter`, which the alerts widget's Intersects dropdown sends and
  // the alerts layer snapshot carries as a context layer (PZB-1468).
  natural_forests: naturalForestLayer({
    label: "datasets.naturalLands.legend.naturalForestsFilter",
    info: "Alerts are restricted to natural forest in the SBTN Natural Lands Map (2020 baseline): natural forests, natural peat forests, mangroves and wet natural forests.",
  }),
};

/**
 * Feature flag gating the curated LGMS net-flux insights while they are
 * reviewed (PZB-1247/1248). Opt in with `?ff=net-flux`.
 */
export const NET_FLUX_FEATURE_FLAG = "net-flux";

/** Same URL the backend hands back as the `primary_forest` context layer. */
const PRIMARY_FOREST_TILE_URL =
  "https://tiles.globalforestwatch.org/umd_regional_primary_forest_2001/v201901/uint16/{z}/{x}/{y}.png";

/**
 * Standalone IFL raster tiles. Same endpoint the backend hands back as the
 * `intact_forest` context layer, so the card and the context sub-layer render
 * from one source.
 */
const INTACT_FOREST_TILE_URL =
  "https://tiles.globalforestwatch.org/ifl_intact_forest_landscapes/v2025/default/{z}/{x}/{y}.png";

/**
 * LGMS raster tiles (v1.0.3). One endpoint serves the whole system: `layer`
 * picks the sector and `flux_type` the measure, so the cards below differ only
 * in those two query params.
 *
 * `flux_type` is a strict enum — `net` | `gross_emissions` | `gross_removals`.
 * Anything else (`net_flux`, notably) is rejected with a 422, and the tile
 * simply never paints.
 */
const LGMS_TILE_BASE =
  "https://tiles.globalforestwatch.org/wri_land_ghg_monitoring_system/v1.0.3/dynamic/{z}/{x}/{y}.png";

type LgmsLayer = "lgms" | "lulucf" | "agriculture" | "cropland" | "livestock";
type LgmsFluxType = "net" | "gross_emissions" | "gross_removals";

const lgmsTileUrl = (layer: LgmsLayer, fluxType: LgmsFluxType): string =>
  `${LGMS_TILE_BASE}?layer=${layer}&flux_type=${fluxType}`;

/**
 * BrBG ramp the LGMS tiles render net flux with, sink (teal) → source (brown),
 * sampled from the published v1.0.3 tiles. These are the same browns and teals
 * the net-flux charts use (`src/features/net-flux`), so the map layer and the
 * analysis read as one dataset. The pale middle class straddles zero — the
 * divergent legend labels that midpoint itself.
 */
const LGMS_NET_FLUX_RAMP = [
  "#003c30",
  "#01665e",
  "#35978f",
  "#80cdc1",
  "#c7eae5",
  "#d9e7d5",
  "#f6e8c3",
  "#dfc27d",
  "#bf812d",
  "#8c510a",
  "#543005",
];

/**
 * Brown ramp the LGMS tiles render gross agricultural emissions with, sampled
 * from the published v1.0.3 AgricultureEmissions colormap. These must stay in
 * sync with the tile-cache algorithm — the earlier YlOrBr ramp was replaced
 * because it read as orange/red on screen while the tiles are brown (PZB-1426).
 */
const LGMS_EMISSIONS_RAMP = [
  "#fef6e4",
  "#f6e8c3",
  "#dfc27d",
  "#bf812d",
  "#8c510a",
  "#54300d",
];

/**
 * Units come from the data-lake asset path (`.../Mg_CO2e_yr-1/...`):
 * per-pixel megagrams CO2e per year.
 */
const LGMS_UNIT = "Mg CO2e/yr";

// Only the two end stops carry a label: the divergent/sequential legends read
// `items[0]` and `items[at(-1)]` and render the rest as a continuous bar.
const lgmsRampItems = (ramp: string[], minLabel: string, maxLabel: string) =>
  ramp.map((color, i) => {
    const text =
      i === 0 ? minLabel : i === ramp.length - 1 ? maxLabel : undefined;
    return text === undefined ? { color } : { color, label: { text } };
  });

const lgmsNetFluxLegend = (
  title: string,
  info: string,
  note: string
): DatasetLegendConfig => ({
  title,
  type: "divergent",
  color: "#543005",
  unit: LGMS_UNIT,
  items: lgmsRampItems(LGMS_NET_FLUX_RAMP, "<−30", ">90"),
  info,
  note,
});

const lgmsEmissionsLegend = (
  title: string,
  info: string,
  note: string,
  maxValue: number
): DatasetLegendConfig => ({
  title,
  type: "sequential",
  color: "#54300d",
  unit: LGMS_UNIT,
  items: lgmsRampItems(LGMS_EMISSIONS_RAMP, "0", `>${maxValue}`),
  info,
  note,
});

/**
 * Each card's description, methodology, cautions and citation are copied
 * verbatim from its entry in project-zeno's `src/agent/datasets/catalog/`
 * (main 5626d01b). The agent sends that text with a picked dataset, so the
 * chat card's info modal shows it; copying it keeps the Data catalog and map
 * legend modals the same. Change the YAML first, then copy it here. Exceptions:
 * LGMS keeps its approved copy (see lgms-metadata.ts), and Primary Forests and
 * Intact Forest Landscapes have no catalog entry.
 */
export const DATASET_CARDS: (DatasetCardConfig & { img?: string })[] = [
  {
    dataset_id: DATASET_IDS.integratedAlerts,
    dataset_name: "Integrated alerts",
    shortName: "Integrated alerts",
    data_layer: "Integrated alerts",
    context_layer: null as string | null,
    img: "/dataset_card_dist_alerts.webp",
    cadence: "daily",
    legendPeriod: "days",
    resolution: "10 m",
    geographic_coverage: "global",
    provider: "GFW",
    description:
      "Integrated Alerts, assembled by Global Forest Watch, aggregates near-real-time deforestation and vegetation disturbance alerts from four alert systems (DIST-ALERT, GLAD-L, GLAD-S2, RADD) into a single integrated layer at 10-meter resolution with global coverage. Integrating the systems detects disturbance faster than any single system alone, since the layer updates whenever any source system updates. Alerts are classified low confidence on first detection, high confidence when detected multiple times by a single system (two or more times for GLAD-L, GLAD-S2 and RADD; four or more for DIST-ALERT), and highest confidence when detected by two or more systems — where multiple sensors observe the same change, false detections are effectively eliminated.",
    methodology:
      "The integrated layer combines DIST-ALERT (OPERA/HLS, resampled from 30m to 10m), GLAD-L (Landsat, resampled from 30m to 10m), GLAD-S2 (Sentinel-2, 10m), and RADD (Sentinel-1 radar, 10m) alerts on a common 10m grid, avoiding double counting of overlapping alerts by classifying them at a higher confidence level. Alerts from multiple systems within 180 days (6 months) of each other are treated as a single event, and the earliest detection date within that window is preserved as the alert date; with DIST-ALERT included, an alert date can be overwritten when a new disturbance is detected more than 180 days later in the same pixel. The systems have differing spatial and temporal coverage and definitions of forest and vegetation disturbance; see the source publications for details. Available on Google Earth Engine (asset projects/landandcarbon/assets/integrated_dist_alerts/intdist_tropics).",
    cautions:
      "Although often called 'deforestation alerts', these detect forest or vegetation disturbances and do not distinguish human-caused from other disturbance types; within plantation forests alerts may indicate timber harvesting rather than conversion to a non-forest land use. We do not recommend using alerts for global or regional trend assessment, nor for area estimates; use annual tree cover loss for that. Recent alerts include false positives that have yet to raise their confidence level and may later be removed. The 'highest confidence' level can only be achieved where more than one alert system was operating for that region and time period. Because DIST-ALERT and GLAD-L are resampled from 30m to 10m, the count of integrated alerts is much greater than the native 30m alerts and pixels may not align exactly. Confidence levels can change retroactively as source data is updated; low-confidence alerts are not shown for DIST-ALERT on GFW.",
    citation:
      '"Global Integrated Disturbance Alerts". UMD/GLAD and WUR, accessed through Global Forest Watch on [date].',
    tile_url:
      "https://tiles.globalforestwatch.org/gfw_integrated_dist_alerts/latest/dynamic/{z}/{x}/{y}.png?render_type=true_color",
    legend: {
      title: "Integrated Disturbance Alerts",
      color: "#C92A6D",
      items: [
        { label: "datasets.integratedAlerts.legend.low", color: "#EDA4C2" },
        { label: "datasets.integratedAlerts.legend.high", color: "#DC6699" },
        { label: "datasets.integratedAlerts.legend.highest", color: "#C92A6D" },
      ],
      type: "symbol",
      info: "Integrated alerts show potential near-real-time vegetation and forest disturbance from four alert systems: DIST-ALERT, GLAD-L, GLAD-S2, and RADD. Highest confidence alerts were detected by multiple systems.",
      note: "Near-real-time integrated disturbance alerts by confidence level. Alerts indicate potential disturbance, not definitive deforestation or permanent conversion.",
    },
  },
  {
    dataset_id: DATASET_IDS.landCover,
    dataset_name: "Global land cover",
    shortName: "Land cover",
    context_layer: null as string | null,
    img: "/dataset_card_land_cover.webp",
    cadence: "annual",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "GLAD / GPW",
    categories: ["land-use"],
    description:
      "This Global Land Cover dataset is a combination of two global datasets: the GLAD Land Cover and Land Use Change annual data and the Global Pasture Watch Grassland Class Collection 2 Cultivated Grasslands annual data. This combination is annual from 2015 through 2024. This dataset shows land covers and uses including: bare ground and sparse vegetation, short vegetation, tree cover, wetlands, water, snow/ice, cropland, cultivated grasslands, and built-up land.",
    methodology:
      "This Global Land Cover time series was created by combining annual GLAD Land Cover and Land Use Change data from the UMD GLAD lab with annual Cultivated Grassland data from the Global Pasture Watch consortium.\nThe GLAD Land Cover and Land Use Change data is a combination of separate supervised classification models for each of the major thematic classes. The models were run on Landsat Analysis Ready Data (ARD) and were calibrated locally or regionally. Each class was validated with a statistical sample analysis. The forest height, cropland, snow/ice, built-up, and water were combined with a vegetation fraction layer with a specific hierarchy in order to create the combined land cover map for each year. A wetland layer was overlaid onto the data in forest and short vegetation areas. Because of the continuous nature of the vegetation fraction, forest height, and water classes, we re-classified the values into eight classes: bare ground & sparse vegetation (<20% vegetation fraction), short vegetation (>=20% vegetation fraction <5m in height), tree cover (>=5m in height), wetland short vegetation, water (20-100% of the year), snow & ice, cropland, and built-up. Each land cover was validated separately with overall accuracies as follows: Forest extent in 2020: 97.2% (0.7 s.e.), Cropland extent in 2016-2019: 97.2%(0.3 s.e.), Snow/Ice extent in 2020: 99.8% (0.04 s.e.). There was also validation done for the changes over time for each class, available in the full paper.\nThe Cultivated Grasslands layer from Global Pasture Watch, which shows the spatiotemporal distribution of cultivated and natural/semi-natural grassland classes, was produced by using GLAD Landsat ARD-2 image archive, accompanied by climatic, landform and proximity covariates, spatiotemporal machine learning (per-class Random Forest) and over 2.3 M reference samples (visually interpreted in Very High Resolution imagery). Custom probability thresholds (based on five-fold spatial cross-validation) were used to derive dominant class maps with balanced user's and producer's accuracy, resulting in f1 score of 0.64 and 0.75 for cultivated and natural/semi-natural grassland, respectively.\nThe areas with a probability over 42% for natural/semi-natural grasslands and 38% for cultivated grasslands were combined into a dominant map where the natural/semi-natural class has priority. Cultivated Grassland pixels from the dominant class map were isolated and inserted into the short vegetation and wetland classes in the GLAD data as an eighth class.",
    cautions:
      "This dataset represents land covers and some land uses, but when calculating areas of change, it should be noted that it shows land cover change, not necessarily land use change. It also does not represent conversion, a concept defined by the Accountability Framework initiative. Caution should be used if using this land cover change data over the full time period since it does not capture all the changes in the time series, only what the pixels were in 2015 and 2024.\nTransitions between the 'bare ground & sparse vegetation' and 'short vegetation' or 'wetland short vegetation' classes can be due to precipitation patterns or minor changes in vegetation cover and are not necessarily large changes in vegetation cover or degradation.\nIf a user asks about tree cover loss due to another land cover type, answer with both an area of TCL due to a certain driver (TCL grouped by a specific driver) and percent of loss that was due to that driver, NOT with the land cover change areas from this product.\nLand cover transitions to vegetation are not necessarily restoration. Users should exercise caution if using this data at the local scale. We encourage ground-truthing data if using this for decision-making. Data is not suitable for within year dynamics like crop cycles and flood pulses.",
    citation:
      "Annual 30-m maps of Global Land Cover and Land Use 2015-2024 based on [GLAD Land Cover and Land Use Change](https://www.frontiersin.org/articles/10.3389/frsen.2022.856903/full) and [Global Pasture Watch Grassland class and extent](https://www.nature.com/articles/s41597-024-04139-6). Land & Carbon Lab 2025.\nSources: Potapov, P., Hansen, M. C., Pickens, A., Hernandez-Serna, A., Tyukavina, A., Turubanova, S., Zalles, V., Li, X., Khan, A., Stolle, F., Harris, N., Song, X.-P., Baggett, A., Kommareddy, I. and Kommareddy, A. 2022. The global 2000-2020 land cover and land use change dataset derived from the Landsat archive: first results. - Frontiers in Remote Sensing. 3: 856903.\nParente, L., Sloat, L., Mesquita, V., Consoli, D., Stanimirova, R., Hengl, T., Bonannella, C., Teles, N., Wheeler, I., Hunter, M., Ehrmann, S., Ferreira, L., Mattos, A. P., Oliveira, B., Meyer, C., Şahin, M., Witjes, M., Fritz, S., Malek, Z., & Stolle, F. (2024). Annual 30-m maps of global grassland class and extent (2000-2022) based on spatiotemporal Machine Learning. Scientific Data, 11(1), 1303. [doi:10.1038/s41597-024-04139-6](https://doi.org/10.1038/s41597-024-04139-6)",
    tile_url: `${EOAPI_HOST}/raster/collections/global-land-cover-v-2/items/global-land-cover-2024/tiles/WebMercatorQuad/{z}/{x}/{y}.png?colormap=%7B%221%22%3A%20%5B254%2C%20254%2C%20204%5D%2C%222%22%3A%20%5B185%2C%20185%2C%2030%5D%2C%223%22%3A%20%5B36%2C%20110%2C%2036%5D%2C%224%22%3A%20%5B116%2C%20214%2C%20180%5D%2C%225%22%3A%20%5B107%2C%20174%2C%20214%5D%2C%226%22%3A%20%5B172%2C%20209%2C%20232%5D%2C%227%22%3A%20%5B255%2C%20241%2C%20131%5D%2C%228%22%3A%20%5B232%2C%20118%2C%2093%5D%2C%229%22%3A%20%5B255%2C%20205%2C%20115%5D%7D&assets=asset&expression=asset%2A%28asset%3C10%29%2A%28asset%3E0%29&asset_as_band=True`,
    legend: {
      title: "Global land cover (2024)",
      color: "#8E3037",
      items: [
        { label: LAND_COVER_LABELS.tree_cover, color: "#246E24" },
        { label: LAND_COVER_LABELS.wetland_short_vegetation, color: "#74D6B4" },
        { label: LAND_COVER_LABELS.short_vegetation, color: "#B9B91E" },
        {
          label: LAND_COVER_LABELS.bare_and_sparse_vegetation,
          color: "#FEFECC",
        },
        { label: LAND_COVER_LABELS.water, color: "#6BAED6" },
        { label: LAND_COVER_LABELS.snow_ice, color: "#ACD1E8" },
        { label: LAND_COVER_LABELS.cropland, color: "#fff183" },
        { label: LAND_COVER_LABELS.cultivated_grasslands, color: "#FFCD73" },
        { label: LAND_COVER_LABELS.built_up, color: "#e8765d" },
      ],
      type: "categorical",
      info: "This dataset includes built-up land as one of its land cover classes, which directly corresponds to urban areas. It provides global coverage with annual data from 2015-2024, making it the most appropriate dataset to answer questions about urban area extent worldwide.",
      note: "Single-year global land cover snapshot for composition and baseline context.",
    },
  },
  {
    dataset_id: DATASET_IDS.grasslands,
    dataset_name: "Global natural/semi-natural grassland extent",
    shortName: "Grasslands",
    context_layer: null as string | null,
    img: "/dataset_card_grasslands.webp",
    cadence: "annual",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "GPW Consortium, LCL",
    categories: ["land-use"],
    description:
      "Annual 30 m maps of global natural/semi-natural grassland extent from 2000 to 2022. This dataset defines grasslands very broadly such that they encompass grasslands, shrublands, and savannas by including any land cover type which contains at least 30% of dry or wet low vegetation, dominated by grasses and forbs (less than 3 meters) and a:\n  maximum of 50% tree canopy cover (greater than 5 meters),\n  maximum of 70% of other woody vegetation (scrubs and open shrubland), and\n  maximum of 50% active cropland cover in mosaic landscapes of cropland & other vegetation.\nNatural/semi-natural grassland: Relatively undisturbed native grasslands/short-height vegetation, such as steppes and tundra, as well as areas that have experienced varying degrees of human activity in the past, which may contain a mix of native and introduced species due to historical land use and natural processes. In general, they exhibit natural-looking patterns of varied vegetation and clearly ordered hydrological relationships throughout the landscape.",
    methodology:
      "The dataset showing the spatiotemporal distribution of natural/semi-natural grassland classes was produced by using GLAD Landsat ARD-2 image archive, accompanied by climatic, landform and proximity covariates, spatiotemporal machine learning (per-class Random Forest) and over 2.3 M reference samples (visually interpreted in Very High Resolution imagery). Custom probability thresholds (based on five-fold spatial cross-validation) were used to derive dominant class maps with balanced user's and producer's accuracy, resulting in f1 score of 0.75 for natural/semi-natural grassland.",
    cautions:
      'Despite the flexibility provided by the probability maps, we note several classification issues and limitation in our natural/semi-natural grassland predictions (see Table 6). Most of these issues (e.g. specially the miss-classification errors) are not trivial to resolve in the face of Random Forest as a complex and non-linear prediction system, as we are not sure these outcomes happen because of (1) extrapolation problems, (2) noise/limited detectability in the Landsat images, (3) fuzzy definition of grassland classes, (4) need of more specialized and regional/local ML models, or (5) simply a lack of training points in these areas. It appears that intensively managed grasslands, with high homogeneity under many conditions, have a high chance of being confused with other classes that have very similar spectral properties, such as urban mosaics (i.e. buildings, sparse trees and grass fields with different densities) or (greenish) croplands with similar vegetation height and spatial configuration (such as cereal crops). Less intensively cultivated grasslands, where more diverse plant species can be found and where the landscape may not be very regular, are easily confused with grasslands that are not cultivated or (semi) natural herbaceous vegetation, in general. In addition, the spectral signal of cultivated grasslands can not be as clearly distinguished from natural/semi-natural grassland as it could be from croplands, where there are clear breaks in vegetation growth in cases where multi-temporal clear-sky images are available. The distinction between cultivated and natural/semi-natural grasslands has been notoriously difficult to map in the past, which has also affected our reference data collection and harmonization process. Hence, our reference labeling protocol relied on more indirect indicators of management, such as fences and other typical infrastructure, hay bales, machine presence, and even animal presence in the field or geometric shapes of the landscape. This may lead to an underestimation of signs of cultivation that may be less intensive or where VHR imagery was not available at the time of management practices. Under-estimation of grassland extent\n  Grassland extent is under-predicted in southeastern Africa (mainly in Zimbabwe and Mozambique)\n  and in eastern Australia (mainly in the shrublands and woodlands of the Mulga ecoregion).\nCropland misclassified as grassland\n  In the state of Montana, USA, cropland areas located on historical prairie areas have high\n  probability values for natural/semi-natural grassland and low values for cultivated grassland.\n  Sudan, Niger, Uganda, Kenya, and Mali have several cropland areas with high probability\n  values for natural/semi-natural grassland.\nMixed farmland mosaics misclassified as grassland\n  Farmland mosaics in North-Eastern Uganda\'s present high probability for both grassland classes,\nMacroscopic errors\n  Although important for grassland separation, the 1-km accessibility maps and MODIS products\n  (MOD11A2 and MCD19A2) introduced curvilinear macroscopic errors (due to the downscaling\n  strategy based on cubicspline) in Uruguay, Southwest Argentina, South of Angola and in\n  Sahel region in Africa.\n  Due to the Landsat 7 Scan Line Corrector failure, regular stripes of grassland probabilities\n  are visible at parcel-level. This issue is more prominent in 2012, where GLAD Landsat ARD-2\n  relies only in Landsat 7 imagery.\nSpectral overlap between natural and cultivated grasslands (especially fallow fields or lightly grazed areas) can result in misclassification. Regional differences in management practices may not be detectable in global models. Data likely reflects a snapshot per year, not intra-annual dynamics or land use rotations (e.g. grazing/fallow cycles). Definitions of "natural", "semi-natural", and "cultivated" vary by region and culture; users should not assume the dataset reflects legal or ecological classifications in every context. Short-term disturbances (fire, grazing, flood) might be:\n  1. Misclassified as change\n  2. Undetected if recovery is rapid\n  3. Dataset may not represent functional health of grasslands (e.g. degradation, productivity loss).\nIt\'s important to understand that while natural / semi-natural grassland areas can and do support grazing by wild ruminants and domestic livestock, these areas can still retain significant ecological value. These ecosystems continue to provide carbon storage, biodiversity habitat, and ecosystem services such as water regulation, pollination, and soil stabilization. However, once lost to cropland or pasture (through intensive management actions such as plowing or planting), or built areas (e.g. cities or energy infrastructure), or are seriously degraded (e.g. become bare ground) many of those benefits are lost or severely diminished. Very long crop rotations or shifting cultivation systems may be captured in our analysis as loss events. While these land use changes may be temporary or part of cyclical agricultural practices, they can resemble permanent conversion in satellite-based land cover datasets, particularly when vegetation structure changes significantly or persists across multiple years. Many forms of degradation, such as declines in plant diversity, aboveground productivity, soil health, or subtle structural changes, may not result in a detectable land cover change and are therefore not reflected as Natural / semi-natural grassland loss. Not all gross gains detected in natural / semi-natural grassland areas reflect deliberate or ecologically desirable restoration. Some observed transitions may result from land abandonment rather than active restoration, and in some cases regrowth may be dominated by invasive species or woody plant encroachment. Further, long fallow periods within rotational or shifting agricultural systems may be misclassified as gains when in fact they are part of a temporary cycle.  Some gains may reflect early successful stages or temporary states rather than mature, functioning, and recovered ecosystems. Area estimates for this analysis were derived using pixel counting, which involves summing the number of 30-m pixels classified as natural/semi-natural grasslands and converting this count to an area estimate. However, pixel counting is not best practice for area estimation., as it does not account for classification uncertainties or biases.',
    citation:
      "Parente, L., Sloat, L., Mesquita, V., Consoli, D., Stanimirova, R., Hengl, T., Bonannella, C., Teles, N., Wheeler, I., Hunter, M., Ehrmann, S., Ferreira, L., Mattos, A. P., Oliveira, B., Meyer, C., Şahin, M., Witjes, M., Fritz, S., Malek, Z., & Stolle, F. (2024). Annual 30-m maps of global grassland class and extent (2000-2022) based on spatiotemporal Machine Learning. Scientific Data, 11(1), 1303. [doi:10.1038/s41597-024-04139-6](https://doi.org/10.1038/s41597-024-04139-6)",
    tile_url: `${EOAPI_HOST}/raster/collections/grasslands-v-1/items/grasslands-2022/tiles/WebMercatorQuad/{z}/{x}/{y}.png?colormap=%7B%220%22%3A%20%5B0%2C%200%2C%200%2C%200%5D%2C%20%221%22%3A%20%5B0%2C%200%2C%200%2C%200%5D%2C%20%222%22%3A%20%5B255%2C%20153%2C%2022%2C%20255%5D%2C%20%223%22%3A%20%5B0%2C%200%2C%200%2C%200%5D%7D&assets=asset&expression=asset%2A%28asset%3C4%29%2A%28asset%3E%3D0%29&asset_as_band=True`,
    legend: {
      title: "Global Grasslands (2000-2022)",
      color: "#ff9916",
      items: [{ label: "datasets.grasslands.legend.extent", color: "#ff9916" }],
      type: "symbol",
      info: "This dataset provides global coverage with annual data from 2000-2024, making it the most appropriate dataset to answer questions about grassland area extent worldwide.",
      note: "Annual maps of natural and semi-natural grasslands including savannas and shrublands.",
      unit: "ha",
    },
  },
  {
    dataset_id: DATASET_IDS.naturalLands,
    dataset_name: "SBTN Natural Lands Map",
    shortName: "Natural lands",
    context_layer: null as string | null,
    img: "/dataset_card_natural_lands.webp",
    cadence: "2020",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "SBTN, WRI",
    categories: ["land-use"],
    description:
      'The SBTN Natural Lands Map v1.1 is a 2020 baseline map of natural and non-natural land covers intended for use by companies setting science-based targets for nature, specifically the SBTN Land target #1: no conversion of natural ecosystems. This map is global with 30m resolution and was made by compiling existing global and regional data including the GLAD Global Land Cover and Change data, ESA WorldCover, and many other land cover and use datasets.\n"Natural" and "non-natural" definitions were adapted from the Accountability Framework initiative\'s definition of a natural ecosystem as "one that substantially resembles - in terms of species composition, structure, and ecological function - what would be found in a given area in the absence of major human impacts" and can include managed ecosystems as well as degraded ecosystems that are expected to regenerate either naturally or through management (AFi 2024). The SBTN Natural Lands Map operationalizes this definition by using proxies based on available data that align with AFi guidance to the extent possible.\nClasses includes natural: natural forests, natural short vegetation, natural water, mangroves, bare, snow, wet natural forests, natural peat forests, wet natural short vegetation, natural peat short vegetation; and Non-natural: crop, built, non-natural tree cover, non-natural short vegetation, non-natural water, wet non-natural tree cover, non-natural peat tree cover, wet non-natural short vegetation, non-natural peat short vegetation, non-natural bare.',
    methodology:
      "The SBTN Natural Lands Map is a compilation of many global and regional land cover and land use datasets through a decision tree to disaggregate natural land from non-natural lands, according to definition of natural by the Accountability Framework. Global land cover and use datasets were overlaid with a hierarchy by land cover class, and then regional data replaced the global data, where available. The binary natural/non-natural classes were validated independently by IIASA.",
    cautions:
      '"Natural" and "non-natural" definitions were adapted from the Accountability Framework initiative\'s definition of a natural ecosystem as "one that substantially resembles - in terms of species composition, structure, and ecological function - what would be found in a given area in the absence of major human impacts" and can include managed ecosystems as well as degraded ecosystems that are expected to regenerate either naturally or through management (AFi 2024). The SBTN Natural Lands Map operationalizes this definition by using proxies based on available data that align with AFi guidance to the extent possible. These definitions may not match all uses of the term "natural" so users should exercise caution when using this map out of the conversion-free supply chains context.\nThis map overestimates the extent of natural lands, and while remote sensing data, on which the map is based, can provide powerful insights, additional field work should be used for validation and to understand local dynamics. Caution should be used if calculating areas with the SBTN Natural Lands Map.\nNatural forests include the following classes: natural forest, natural peat forests, wetland natural forests, and mangroves (2,5,8,9).',
    citation:
      'Mazur, E., M. Sims, E. Goldman, M. Schneider, M.D. Pirri, C.R. Beatty, F. Stolle, M. Stevenson. 2025. "SBTN Natural Lands Map v1.1: Technical Documentation". Science Based Targets for Land Version 1 - Supplementary Material. Science Based Targets Network. [SBTN Natural Lands Map Technical Documentation](https://sciencebasedtargetsnetwork.org/wp-content/uploads/2025/02/Technical-Guidance-2025-Step3-Land-v1_1-Natural-Lands-Map.pdf)',
    tile_url: `${EOAPI_HOST}/raster/collections/natural-lands-v-1-1/tiles/WebMercatorQuad/{z}/{x}/{y}.png?colormap=%7B%222%22%3A%20%5B36%2C%20110%2C%2036%2C%20255%5D%2C%20%223%22%3A%20%5B185%2C%20185%2C%2030%2C%20255%5D%2C%20%224%22%3A%20%5B107%2C%20174%2C%20214%2C%20255%5D%2C%20%225%22%3A%20%5B6%2C%20162%2C%20133%2C%20255%5D%2C%20%226%22%3A%20%5B254%2C%20254%2C%20204%2C%20255%5D%2C%20%227%22%3A%20%5B172%2C%20209%2C%20232%2C%20255%5D%2C%20%228%22%3A%20%5B88%2C%20149%2C%2088%2C%20255%5D%2C%20%229%22%3A%20%5B9%2C%2061%2C%209%2C%20255%5D%2C%20%2210%22%3A%20%5B219%2C%20219%2C%20123%2C%20255%5D%2C%20%2211%22%3A%20%5B153%2C%20153%2C%2026%2C%20255%5D%2C%20%2212%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2213%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2214%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2215%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2216%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2217%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2218%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2219%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2220%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%2C%20%2221%22%3A%20%5B211%2C%20211%2C%20211%2C%20255%5D%7D&assets=asset&expression=asset%2A%28asset%3C22%29%2A%28asset%3E1%29&asset_as_band=True`,
    legend: {
      title: SBTN_NATURAL_LANDS_TITLE,
      color: "#A8DCB5",
      items: [
        ...SBTN_NATURAL_CLASSES,
        { label: "datasets.naturalLands.legend.nonNatural", color: "#D3D3D3" },
      ],
      type: "symbol",
      info: 'The Natural lands dataset is the best match because it provides a 2020 baseline map of natural vs non-natural land covers at 30m resolution, which can be used to identify intact/natural landscapes. This dataset specifically defines "natural" ecosystems as those that substantially resemble what would be found without major human impacts, making it ideal for assessing landscape intactness across Canadian provinces.',
      note: "Baseline map separating natural from non-natural lands for conversion assessments. This map may overestimate the extent of natural lands.",
    },
  },
  {
    // Contextual-only layer: IFL has no analytics endpoint, so the card is
    // flagged `viewOnly` and the catalogue badges it VIEW ONLY. Name, colors
    // and description are reused from the context-layer metadata above so the
    // standalone layer and the sub-layer under Tree Cover Loss stay identical.
    dataset_id: CONTEXT_LAYER_METADATA.intact_forest.dataset_id,
    dataset_name: CONTEXT_LAYER_METADATA.intact_forest.dataset_name,
    shortName: "Intact forests",
    context_layer: null,
    img: "/dataset_card_intact_forest.webp",
    cadence: "2000-2025",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "IFL Mapping Team",
    categories: ["forests"],
    viewOnly: true,
    description: IFL_DESCRIPTION,
    tile_url: INTACT_FOREST_TILE_URL,
    legend: IFL_LEGEND,
  },
  {
    // View-only context layer, same pattern as IFL above.
    dataset_id: CONTEXT_LAYER_METADATA.primary_forest.dataset_id,
    dataset_name: CONTEXT_LAYER_METADATA.primary_forest.dataset_name,
    shortName: "Primary forests",
    context_layer: null,
    img: "/dataset_card_primary_forest.webp",
    cadence: "2001",
    resolution: "30 m",
    geographic_coverage: "pan-tropical",
    provider: "UMD/GLAD",
    categories: ["forests"],
    viewOnly: true,
    description: CONTEXT_LAYER_METADATA.primary_forest.description,
    tile_url: PRIMARY_FOREST_TILE_URL,
    legend: CONTEXT_LAYER_METADATA.primary_forest.legend,
  },
  {
    dataset_id: DATASET_IDS.treeCoverLoss,
    dataset_name: "Tree cover loss",
    data_layer: "Tree cover loss",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_tree_cover_loss.webp",
    cadence: "annual",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "UMD",
    defaultStartYear: 2001,
    defaultEndYear: 2025,
    categories: ["forests", "disturbance"],
    description:
      "Tree Cover Loss (Hansen/UMD/GLAD) maps annual global forest loss from 2001 to 2025 at 30-meter resolution using Landsat satellite imagery. It detects stand-replacement disturbances in vegetation over 5 meters tall, including natural forests and plantations. The dataset supports monitoring annual tree cover loss and deforestation trends, fire impacts, and forestry practices, and is widely used for conservation, land-use planning, and environmental policy analysis. This dataset also includes annual greenhouse gas emissions due to tree cover loss, measure in MgCO2e (tonnes of CO2 equivalent).",
    methodology:
      'This data set, a collaboration between the Global Land Analysis & Discovery (GLAD) (https://glad.geog.umd.edu/) lab at the University of Maryland (UMD), Google, USGS, and NASA, measures areas of tree cover loss across all global land (except Antarctica and other Arctic islands) at approximately 30 x 30 meter resolution. The data were generated using multispectral satellite imagery from the Landsat 5 thematic mapper (TM), the Landsat 7 thematic mapper plus (ETM+), and the Landsat 8 Operational Land Imager (OLI) sensors. Over 1 million satellite images were processed and analyzed, including over 600,000 Landsat 7 images for the 2000-2012 interval, and more than 400,000 Landsat 5, 7, and 8 images for updates for the 2011-2022 interval, and additional images used for 2023, 2024 and 2025. The clear land surface observations in the satellite images were assembled and a supervised learning algorithm was applied to identify per pixel tree cover loss.\nIn this data set, "tree cover" is defined as all vegetation greater than 5 meters in height, and may take the form of natural forests or plantations across a range of canopy densities. Tree cover loss is defined as "stand replacement disturbance" which is considered to be clearing of at least half of tree cover within a 30-meter pixel. The exact threshold is variable both through space and time, and is biome-dependent. Tree cover loss may be the result of human activities, including forestry practices such as timber harvesting or deforestation (the conversion of natural forest to other land uses), as well as natural causes such as disease or storm damage. Fire is another widespread cause of tree cover loss, and can be either natural or human-induced.\nThis data set has been updated five times since its creation, and now includes loss up to 2025 (Version 1.13). The analysis method has been modified in numerous ways, including new data for the target year, re-processed data for previous years (2011 and 2012 for the Version 1.1 update, 2012 and 2013 for the Version 1.2 update, and 2014 for the Version 1.3 update), and improved modelling and calibration. These modifications improve change detection for 2011-2025, including better detection of boreal loss due to fire, smallholder rotation agriculture in tropical forests, selective losing, and short cycle plantations. Since the entire historical timeseries was not reprocessed with the updated methodology, time-series assessments should be performed with caution. Read more about the Version 1.13 update here: https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html and access on GEE here: https://developers.google.com/earth-engine/datasets/catalog/UMD_hansen_global_forest_change_2025_v1_13.\nWhen zoomed out (< zoom level 13), pixels of loss are shaded according to the density of loss at the 30 x 30 meter scale. Pixels with darker shading represent areas with a higher concentration of tree cover loss, whereas pixels with lighter shading indicate a lower concentration of tree cover loss. There is no variation in pixel shading when the data is at full resolution (≥ zoom level 13).\nThe tree cover canopy density of the displayed data varies according to the selection - use the legend on the map to change the minimum tree cover canopy density threshold.',
    cautions:
      'In this data set, "tree cover" is defined as all vegetation greater than 5 meters in height, and may take the form of natural forests or plantations across a range of canopy densities. "Loss" indicates the removal or mortality of tree cover and can be due to a variety of factors, including mechanical harvesting, fire, disease, or storm damage. As such, "loss" does not equate to deforestation.\nDue to variation in research methodology and date of content, tree cover, loss, and gain data sets on GFW cannot be compared accurately against each other. Accordingly, "net" loss cannot be calculated by subtracting figures for tree cover gain from tree cover loss, and current (post-2000) tree cover cannot be determined by subtracting figures for annual tree cover loss from year 2000 tree cover.\nThe 2011-2025 data was produced using an updated methodology: https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html. Comparisons between the original 2001-2010 data and the 2011-2025 update should be performed with caution.\nIn the original publication, the authors evaluated the overall prevalence of false positives (commission errors) in this data at 13%, and the prevalence of false negatives (omission errors) at 12%, though the accuracy varies by biome and thus may be higher or lower in any particular location. The model often misses disturbances in smallholder landscapes, resulting in lower accuracy of the data in sub-Saharan Africa, where this type of disturbance is more common. Largely because of a delay between an actual disturbance and the event being observed by the satellite imagery, the authors are 75% confident that the loss occurred within the stated year, and 97% confident that it occurred within a year before or after. Users of the data can smooth out such uncertainty by examining the average over multiple years. Read our blog series: globalforestwatch.org/blog/data/how-accurate-is-accurate-enough-examining-the-glad-global-tree-cover-change-data-part-1.htm; on the accuracy of this data for more information.',
    citation:
      'Hansen et al., 2013. "High-Resolution Global Maps of 21st-Century Forest Cover Change." Accessed through Global Forest Watch on [date]. [www.globalforestwatch.org](https://www.globalforestwatch.org)\nLearn more: https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html',
    tile_url:
      "https://tiles.globalforestwatch.org/umd_tree_cover_loss/latest/dynamic/{z}/{x}/{y}.png?tree_cover_density_threshold=30&render_type=true_color",
    legend: {
      title: "Tree cover loss (2001-2025)",
      color: "#DC6C9A",
      items: [
        { label: "datasets.treeCoverLoss.legend.loss", color: "#DC6C9A" },
      ],
      type: "symbol",
      info: "Tree cover loss dataset can detect stand-replacement disturbances including plantations and supports monitoring forestry practices. The driver context layer would help distinguish harvesting from other causes of tree loss, making it ideal for tracking plantation harvesting cycles.",
      note: "Annual locations of tree cover removal across both natural forests and plantations at the selected canopy density threshold.",
      unit: "ha",
    },
  },
  {
    dataset_id: DATASET_IDS.treeCoverLossDrivers,
    dataset_name: "Tree cover loss by dominant driver",
    shortName: "TCL by driver",
    data_layer: "Tree cover loss by dominant driver",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_tree_cover_loss_drivers.webp",
    cadence: "2001-2025",
    resolution: "1 km",
    geographic_coverage: "global",
    provider: "WRI / Google",
    categories: ["forests", "disturbance"],
    description:
      "Shows the dominant driver of tree cover loss over the time period 2001-2025. A driver is defined as the direct cause of tree cover loss, and can include both temporary disturbances (natural or anthropogenic) or permanent loss of tree cover due to a change to a non-forest land use (e.g., deforestation).  The dominant driver is defined as the direct driver that caused the majority of tree cover loss within each 1 km cell over the time period. Classes are defined as follows: - Permanent agriculture: Long-term, permanent tree cover loss for small- tolarge-scale agriculture. - Hard commodities: Loss due to the establishment or expansion of mining or energy infrastructure. - Shifting cultivation: Tree cover loss due to small- to medium-scale clearing for temporary\n  cultivation that is later abandoned and followed by subsequent regrowth of secondary forest or\n  vegetation.\n- Logging: Forest management and logging activities occurring within managed, natural or\n  semi-natural forests and plantations, often with evidence of forest regrowth or planting in\n  subsequent years.\n- Wildfire: Tree cover loss due to fire with no visible human conversion or agricultural\n  activity afterward. Fires may be started by natural causes (e.g. lightning) or may be\n  related to human activities (accidental or deliberate).\n- Settlements and infrastructure: Tree cover loss due to expansion and intensification of roads,\n  settlements, urban areas, or built infrastructure (not associated with other classes).\n  Other natural disturbances: Tree cover loss due to other non-fire natural disturbances\n  (e.g., landslides, insect outbreaks, river meandering). If loss due to natural causes is\n  followed by salvage or sanitation logging, it is classified as logging.",
    methodology:
      "These data were produced in a collaboration between the World Resources Institute and Google DeepMind. The data were developed using a global neural network model (ResNet) trained on a set of samples collected through visual interpretation of very high-resolution satellite imagery. The model used satellite imagery (Landsat 7 & 8, Sentinel-2) and ancillary data to classify the seven driver categories. Overall accuracy of the model is 90.5%, with regional accuracies varying from 82.8% in Southeast Asia to 94.1% in Asia. Global per class producer's and user's accuracy are highest for the permanent agriculture, logging, and wildfire classes (over 90%), and generally lower for rarer classes, such as hard commodities, settlements and infrastructure, and other natural disturbances. A full description of the methods and accuracy statistics are available in the publication. The data is also available on [Google Earth Engine](https://developers.google.com/earth-engine/datasets/catalog/projects_landandcarbon_assets_wri_gdm_drivers_forest_loss_1km_v1_2_2001_2025)",
    cautions:
      "The grouping of drivers into deforestation and temporary disturbances (i.e., likely followed by regrowth) is indicative of how these classes are defined in the data and should be considered an approximation. This product does not monitor regrowth or permanence of loss following each loss event. This product does not distinguish between the loss of natural forest and planted trees (e.g., plantations, tree crops, or agroforestry systems). While tree cover loss associated with the permanent agriculture, hard commodities, and settlements & infrastructure classes represent a close approximation of deforestation, they do not always represent the conversion of natural forests to other land uses and in some cases may represent loss of planted trees. Similarly, replacement of natural forest with wood fiber plantations is not distinguished from routine harvesting within existing plantations established before 2000, as these are both included in the logging class. These data are limited in scope to attributing drivers to tree cover loss as mapped by the Hansen et al. 2013 tree cover loss product, and therefore the detection of loss is subject to the accuracy of that product. This product shows the dominant driver in each 1 km cell over the entire period. It does not show multiple drivers if they occur in the same cell at smaller scales, nor does it detail the sequence of drivers if multiple occurred at different times within the period. A full description of limitations is included in the publication.",
    citation:
      'Use the following credit when these data are displayed: "Tree cover loss by dominant driver". WRI/Google DeepMind. Accessed from Global Forest Watch on [Date]. [www.globalforestwatch.org](https://www.globalforestwatch.org) Use the following credit when these data are cited: Sims, M.J., R. Stanimirova, A. Raichuk, M. Neumann, J. Richter, F. Follett, J. MacCarthy, K. Lister, C. Randle, L. Sloat, E. Esipova, J. Jupiter, C. Stanton, D. Morris, C. M. Slay, D. Purves, and N. Harris. 2025. "Global Drivers of Forest Loss at 1 Km Resolution." Environmental Research Letters 20 (7): 074027. [doi:10.1088/1748-9326/add606](https://doi.org/10.1088/1748-9326/add606).',
    tile_url:
      "https://tiles.globalforestwatch.org/wri_google_tree_cover_loss_drivers/v1.12/dynamic/{z}/{x}/{y}.png?tree_cover_density_threshold=30&render_type=true_color",
    legend: {
      title: "Tree cover loss by dominant driver (2001-2025)",
      color: "#DC6C9A",
      items: [
        { label: DRIVER_LABELS.logging, color: "#52A44E" },
        { label: DRIVER_LABELS.shifting_cultivation, color: "#E9D700" },
        { label: DRIVER_LABELS.wildfire, color: "#885128" },
        { label: DRIVER_LABELS.other_natural_disturbances, color: "#3B209A" },
        { label: DRIVER_LABELS.settlements_infrastructure, color: "#A354A0" },
        { label: DRIVER_LABELS.hard_commodities, color: "#E58074" },
        { label: DRIVER_LABELS.permanent_agriculture, color: "#E39D29" },
      ],
      type: "symbol",
      info: "This dataset shows the dominant driver of tree cover loss over the time period 2001-2025. The dominant driver is defined as the direct driver that caused the majority of tree cover loss within each 1 km cell over the time period.",
      note: "Shows the dominant driver of deforestation between 2001 and 2025 at the selected canopy density.",
    },
  },
  {
    dataset_id: DATASET_IDS.treeCoverGain,
    dataset_name: "Tree cover gain",
    data_layer: "Tree cover gain",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_tree_cover_gain.webp",
    cadence: "20 years",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "UMD",
    categories: ["forests"],
    description:
      "Tree Cover Gain (Hansen/UMD/GLAD) identifies areas where new tree canopy was established between 2000 and 2020 at 30-meter resolution, using Landsat 7 imagery. It captures both natural forest regrowth and tree plantation cycles, and is useful for tracking large-scale forest recovery trends. The analysis gives the gain in non-overlapping 5-year periods. Users should note that it should not be combined directly with loss or tree cover data to calculate net change. This data set from the GLAD (Global Land Analysis & Discovery) lab at the University of Maryland measures areas of tree cover gain from the year 2000 to 2020 across the globe at 30 x 30 meter resolution, displayed as a 20-year cumulative layer. Tree cover gain was determined using tree height information from the years 2000 and 2020.",
    methodology:
      "Tree height was modeled by the integration of the Global Ecosystem Dynamics Investigation (GEDI) lidar forest structure measurements and Landsat analysis-ready data time-series. The NASA GEDI is a spaceborne lidar instrument operating onboard the International Space Station since April 2019. It provides point-based measurements of vegetation structure, including forest canopy height at latitudes between 52°N and 52°S globally. Gain was identified where pixels had tree height ≥5 m in 2020 and tree height <5 m in 2000. Tree cover gain may indicate a number of potential activities, including natural forest growth, the tree crop rotation cycle, or tree plantation management. When zoomed out (< zoom level 12), pixels of gain are shaded according to the density of gain at the 30 x 30 meter scale. Pixels with darker shading represent areas with a higher concentration of tree cover gain, whereas pixels with lighter shading indicate a lower concentration of tree cover gain. There is no variation in pixel shading when the data is at full resolution (≥ zoom level 12).",
    cautions:
      'In this data set, "tree cover" is defined as woody vegetation with the height of 5 m and taller, and may take the form of natural woodlands, forests, or tree plantations across a range of canopy densities. Tree cover gain does not equate directly to restoration, afforestation or reforestation. Integrated use of other products such as canopy cover density data also available on GFW should be performed with caution. The authors evaluated the accuracy of the product, and the overall accuracy was found to be 99.3%, commission error (false positives) of 28.6%, and omission error (false negatives) of 42.2%. The accuracy does vary by biome and thus may be higher or lower in any particular location. As the omission error is higher than the commission error, this indicates that the product provides conservative estimates of forest dynamics. There was confusion between forest enhancement (existing forest height increase) and forest gain (establishment of forests within the year 2000 non-forest land), and this was more prominent in boreal forest areas where forest height in the year 2000 was difficult to determine.',
    citation:
      "Use the following credit when this data is displayed: Accessed through Global Forest Watch on <date>. [www.globalforestwatch.org](https://www.globalforestwatch.org). Use the following credit when this data is cited: Potapov, P., Hansen, M.C., Pickens, A., Hernandez-Serna, A., Tyukavina, A., Turubanova, S., Zalles, V., Li, X., Khan, A., Stolle, F., Harris, N., Song, X-P., Baggett, A., Kommareddy, I., and Kommareddy, A. 2022. The Global 2000-2020 Land Cover and Land Use Change Dataset Derived From the Landsat Archive: First Results. Frontiers in Remote Sensing, 13, April 2022. [doi:10.3389/frsen.2022.856903](https://doi.org/10.3389/frsen.2022.856903)",
    tile_url:
      "https://tiles.globalforestwatch.org/umd_tree_cover_gain_from_height/latest/default/{z}/{x}/{y}.png",
    legend: {
      title: "Tree cover gain (2000-2020)",
      color: "#3F08F5",
      items: [
        { label: "datasets.treeCoverGain.legend.gain", color: "#3F08F5" },
      ],
      type: "symbol",
      info: "Tree cover gain dataset can detect natural forest regrowth and tree plantation cycles. It is useful for tracking large-scale forest recovery trends.",
      note: "Cumulative areas where tree cover has newly established. Indicates broad patterns of regrowth and plantation expansion.",
      unit: "ha",
    },
  },
  {
    dataset_id: DATASET_IDS.treeCover,
    dataset_name: "Tree cover",
    data_layer: "Tree cover",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_tree_cover.webp",
    cadence: "2000",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "UMD",
    categories: ["forests"],
    description:
      "Tree Cover (Hansen/UMD/GLAD) provides global percent tree canopy cover at 30-meter resolution for the years 2000, based on Landsat 7 imagery. It represents the density of vegetation over 5 meters tall, including both natural forests and plantations. This dataset is useful for establishing historical baselines and comparing tree cover density across different landscapes.",
    methodology:
      'This data set, a collaboration between the GLAD (Global Land Analysis & Discovery) lab at the University of Maryland, Google, USGS, and NASA, displays tree cover over all global land (except for Antarctica and a number of Arctic islands) for the years 2000 at 30 x 30 meter resolution. "Percent tree cover" is defined as the density of tree canopy coverage of the land surface and is color-coded by density bracket (see legend).',
    cautions:
      'For the purpose of this study, "tree cover" was defined as all vegetation taller than 5 meters in height. "Tree cover" is the biophysical presence of trees and may take the form of natural forests or plantations existing over a range of canopy densities.',
    citation:
      'Use the following credit when these data are displayed: Source: Hansen/UMD/Google/USGS/NASA, accessed through Global Forest Watch Use the following credit when these data are cited: Hansen, M. C., P. V. Potapov, R. Moore, M. Hancher, S. A. Turubanova, A. Tyukavina, D. Thau, S. V. Stehman, S. J. Goetz, T. R. Loveland, A. Kommareddy, A. Egorov, L. Chini, C. O. Justice, and J. R. G. Townshend. 2013. "High-Resolution Global Maps of 21st-Century Forest Cover Change." Science 342 (15 November): 850-53. Data available on-line from: [UMD Tree Cover Data](https://glad.umd.edu/dataset/global-2010-tree-cover-30-m). Accessed through Global Forest Watch on <date>. [www.globalforestwatch.org](https://www.globalforestwatch.org)',
    tile_url:
      "https://tiles.globalforestwatch.org/umd_tree_cover_density_2000/v1.8/tcd_30/{z}/{x}/{y}.png",
    legend: {
      title: "Tree cover (2000)",
      color: "#97BD3D",
      items: [{ label: "datasets.treeCover.legend.cover", color: "#97BD3D" }],
      type: "symbol",
      info: "Tree cover gain dataset can detect natural forest regrowth and tree plantation cycles. It is useful for tracking large-scale forest recovery trends.",
      note: "Baseline percent tree canopy cover showing density of woody vegetation at the selected canopy density.",
      unit: "ha",
    },
  },
  {
    dataset_id: DATASET_IDS.treeCoverLossFires,
    dataset_name: "Tree cover loss due to fires",
    shortName: "TCL from fires",
    data_layer: "Tree cover loss due to fires",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_tree_cover_loss.webp",
    cadence: "annual",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "UMD",
    defaultStartYear: 2001,
    defaultEndYear: 2025,
    categories: ["forests", "disturbance", "wildfires"],
    description:
      "Tree Cover Loss From Fires (Hansen/UMD/GLAD) measures areas of tree cover loss due to fire compared to all other drivers across all global land (except Antarctica and other Arctic islands) at approximately 30 × 30-meter resolution.",
    tile_url:
      "https://tiles.globalforestwatch.org/umd_tree_cover_loss_from_fires/latest/dynamic/{z}/{x}/{y}.png?tree_cover_density_threshold=30&render_type=true_color",
    methodology:
      "This data is produced by the [Global Land Analysis & Discovery (GLAD) lab](https://glad.geog.umd.edu/) at the University of Maryland (UMD) and measures areas of tree cover loss due to fire compared to all other drivers across all global land (except Antarctica and other Arctic islands) at approximately 30 × 30-meter resolution. The data were generated using global Landsat-based annual change detection metrics for 2001-2025 as input data to a set of regionally calibrated classification tree ensemble models. The result of the mapping process can be viewed as a set of binary maps (tree cover loss due to fire vs. tree cover loss due to all other drivers).\nIn this data set, “tree cover” is defined as all vegetation greater than 5 meters in height and may take the form of natural forests or plantations across a range of canopy densities. Tree cover loss is defined as “stand replacement disturbance” which is clearing of at least half of tree cover within a 30-meter pixel. The exact threshold is variable both through space and time and is biome-dependent. Tree cover loss due to fire may be caused by natural or human-induced fire activity.\nThe analysis method for the base tree cover loss map on GFW that is used as input for this dataset has been modified in numerous ways to improve detection of boreal loss due to fire, smallholder rotation agriculture in tropical forests, selective logging, and short cycle plantations for data covering the 2011-2025 period. Due to these changes, comparing trends across the 2000-2010 and 2011-2025 periods should be [performed with caution](https://www.globalforestwatch.org/blog/data/20-years-global-tree-cover-loss-data-trends/). You can read more about updates to the tree cover loss modeling process [here](https://storage.googleapis.com/earthenginepartners-hansen/GFC-2023-v1.11/download.html).\nWhen zoomed out (< zoom level 13), pixels of loss are shaded according to the density of loss at the 30 x 30-meter scale. Pixels with darker shading represent areas with a higher concentration of tree cover loss, whereas pixels with lighter shading indicate a lower concentration of tree cover loss. There is no variation in pixel shading when the data is at full resolution (≥ zoom level 13).\nThe tree cover density of the displayed data varies according to the selection - use the legend on the map to change the minimum tree cover canopy density threshold.",
    cautions:
      "Tree cover is defined as all vegetation greater than 5 meters in height and may take the form of natural forests or plantations across a range of canopy densities. Tree cover loss is defined as “stand replacement disturbance” which is considered to be clearing of at least half of tree cover within a 30-meter pixel. The exact threshold is variable both through space and time and is biome-dependent. This may not necessarily equate to deforestation.\nThis dataset does not include low-intensity and understory forest fires that do not result in substantial tree canopy loss at the scale of a 30 m pixel. Fires within recent forest loss due to other drivers are also excluded. Therefore, this data does not include the burning of felled logs following mechanical canopy removal, which is common in slash and burn agriculture and large-scale deforestation.\nConsistent with the global tree cover loss map on GFW, this data only maps the first stand replacing forest disturbance for each pixel between 2001 and 2025. Areas of tree cover loss due to fire that occurred when forest regrowth followed an initial disturbance early in the study period are not detected in this data.\nComparing trends across the 2000-2010 and 2011-2025 periods should be [performed with caution](https://www.globalforestwatch.org/blog/data/20-years-global-tree-cover-loss-data-trends/).",
    citation:
      "Tyukavina, A., P. Potapov, M.C. Hansen, A.H. Pickens, S.V. Stehman, S. Turubanova, D. Parker, et al. 2022. “Global Trends of Forest Loss Due to Fire From 2001 to 2019.” Frontiers in Remote Sensing 3. [https://www.frontiersin.org/article/10.3389/frsen.2022.825190](https://www.frontiersin.org/journals/remote-sensing/articles/10.3389/frsen.2022.825190/). Data available at [https://glad.umd.edu/dataset/Fire_GFL/](https://glad.umd.edu/dataset/Fire_GFL/)",
    legend: {
      title: "Tree cover loss due to fires (2001-2025)",
      color: "#9A5B50 ",
      items: [
        {
          label: "datasets.treeCoverLossFires.legend.fire",
          color: "#9A5B50",
        },
      ],
      type: "symbol",
      info: "This dataset isolates fire as a cause of tree cover loss, showing annual locations where fire-driven stand-replacement disturbances have occurred in forests. Useful for understanding the spatial extent and temporal trends of fire impact on forests.",
      note: "Annual locations of fire-driven tree cover removal at the selected canopy density threshold.",
      unit: "ha",
    },
  },
  {
    dataset_id: DATASET_IDS.forestGhgNetFlux,
    dataset_name: "Forest greenhouse gas net flux (2001-2025)",
    shortName: "GHG net flux",
    data_layer: "Forest greenhouse gas net flux",
    context_layer: null,
    threshold: 30,
    img: "/dataset_card_net_flux.webp",
    cadence: "",
    resolution: "30 m",
    geographic_coverage: "global",
    provider: "WRI",
    categories: ["disturbance", "ghg-fluxes", "forests"],
    description:
      "Maps the balance between emissions from forest disturbances and carbon removals from forest growth between 2001 and 2025, using a globally consistent model. Negative values indicate forest areas acting as net carbon sinks, while positive values show net greenhouse gas sources. This dataset supports climate reporting, forest-based mitigation strategies, and greenhouse gas inventories by identifying where forests are contributing to or helping mitigate climate change. There is no timeseries; values are totals for 2001-2025.",
    methodology:
      "This net flux layer is part of the forest greenhouse gas flux model described in Harris et al. (2021). This paper introduces a geospatial monitoring framework for estimating global forest fluxes which can assist a variety of actors and organizations with tracking greenhouse gas (GHG) fluxes from forests and in decreasing emissions or increasing removals by forests. Net forest flux represents the exchange of GHGs between forests and the atmosphere, calculated as the difference between GHGs emitted by forests and carbon removed by (or sequestered by) forests during the model period. Net carbon flux is calculated by subtracting average gross removals from annual gross emissions in each forested pixel; negative values are where forests were net sinks of carbon and positive values are where forests were net sources of GHGs between 2001 and 2025. Net fluxes are calculated following IPCC Guidelines for national greenhouse gas inventories in each pixel where forests existed in 2000 or were established between 2000 and 2020 according to Potapov et al. 2022. This layer reflects the cumulative net flux during the model period (2001-2025) and must be divided by 25 to obtain average annual net flux; net flux values cannot be assigned to individual years of the model. All input layers were resampled to a common resolution of 0.00025 x 0.00025 degrees each to match Hansen et al. (2013). We have made several updates to the model since its original release. For documentation through the current version, please refer to this blog. For a more detailed description of the changes included through the 2023 tree cover loss launch (released spring 2024) and a comparison of the model's fluxes with those from the Global Carbon Budget and national greenhouse gas inventories, please refer to Gibbs et al. (2025). Net flux is available for download in two different area units over the model duration: 1) megagrams of CO2e emissions/ha, and 2) megagrams of CO2e emissions/pixel. The first is appropriate for visualizing (mapping) net flux because it represents the density of GHG fluxes per hectare. The second is appropriate for calculating the net flux in an area of interest (AOI) because the values of the pixels in the AOI can be summed to obtain the total net flux for that area. The values in the latter were calculated by adjusting the net flux per hectare by the size of each pixel, which varies by latitude. When estimating net flux occurring over a defined number of years between 2001 and 2025, divide the values by the model duration and then multiply by the number of years n the period of interest. Both datasets only include pixels within forests, as defined in the methods of Harris et al. (2021) and updated with tree cover gain through 2020.",
    cautions:
      "Data are the product of modeling and thus have an inherent degree of error and uncertainty. Users are strongly encouraged to read and fully comprehend the metadata and other availabledocumentation prior to data use. Net flux reflects the total over the model period of 2001-2025, not an annual time series from which a trend can be derived. Thus, values must be divided by 25 to calculate average annual net flux. Uncertainty is higher in gross removals than emissions, particularly driven by uncertainty in removal factors. These uncertainties are propagated to the uncertainty in net flux. Values are applicable to forest areas only (canopy cover >30 percent and >5 m height or areas with tree cover gain). See Harris et al. (2021) for further information on the forest definition used in the analysis. Emissions reflect stand-replacing disturbances as observed in Landsat satellite imagery and do not include emissions from unobserved forest degradation. Activity data used as the basis of the estimates contain temporal inconsistencies: Removals data contain temporal inconsistencies because tree cover gain represents a cumulative total from 2000-2020, rather than annual gains as estimated through 2025. Improvements in the detection of tree cover loss due to the incorporation of new satellite data and methodology changes between 2011 and 2015 may result in higher estimates of emissions in recent years compared to earlier years. Refer here for additional information. Large jumps in net flux along some boundary are due to the use of ecozone-specific removal factors. The changes in net flux occur at ecozone boundaries, where different removal factors are applied on each side. This dataset has been updated since its original publication. See Overview for more information.",
    citation:
      "Harris et al. (2021). Global maps of 21st century forest carbon fluxes. Accessed on <date> from Global Forest Watch.",
    tile_url:
      "https://tiles.globalforestwatch.org/gfw_forest_carbon_net_flux/latest/dynamic/{z}/{x}/{y}.png?tree_cover_density_threshold=30",
    legend: {
      title: "GHG net flux",
      type: "divergent",
      color: "#39082a",
      items: [
        { label: "datasets.forestGhgNetFlux.legend.sink", color: "#151d44" },
        { color: "#172447" },
        { color: "#182c4c" },
        { color: "#1a3350" },
        { color: "#1b3a54" },
        { color: "#1c4259" },
        { color: "#1c485d" },
        { color: "#1c4f62" },
        { color: "#1b5766" },
        { color: "#1a5d6a" },
        { color: "#18656e" },
        { color: "#156c72" },
        { color: "#137375" },
        { color: "#117a78" },
        { color: "#12827b" },
        { color: "#17887d" },
        { color: "#25917f" },
        { color: "#349880" },
        { color: "#419d82" },
        { color: "#52a384" },
        { color: "#61a987" },
        { color: "#6fad8b" },
        { color: "#7db390" },
        { color: "#8bb896" },
        { color: "#97bd9c" },
        { color: "#a4c3a3" },
        { color: "#b1c8ac" },
        { color: "#bcceb4" },
        { color: "#c8d4be" },
        { color: "#d3dac8" },
        { color: "#dde0d1" },
        { color: "#e9e7dd" },
        { color: "#ece4ec" },
        { color: "#e3dce7" },
        { color: "#dcd4e5" },
        { color: "#d3cce3" },
        { color: "#ccc3e3" },
        { color: "#c5bbe4" },
        { color: "#beb2e6" },
        { color: "#b9a8e8" },
        { color: "#b4a0e8" },
        { color: "#b097e7" },
        { color: "#ac8de4" },
        { color: "#a885e0" },
        { color: "#a57dd9" },
        { color: "#a174d2" },
        { color: "#9e6dca" },
        { color: "#9a65c0" },
        { color: "#945cb4" },
        { color: "#9056ab" },
        { color: "#8c4fa0" },
        { color: "#864896" },
        { color: "#82438c" },
        { color: "#7c3d82" },
        { color: "#763777" },
        { color: "#70326e" },
        { color: "#6a2d64" },
        { color: "#63275a" },
        { color: "#5c2352" },
        { color: "#551e48" },
        { label: "datasets.forestGhgNetFlux.legend.source", color: "#39082a" },
      ],
      info: "This dataset maps the balance between emissions from forest disturbances and carbon removals from forest growth, making it ideal for identifying where forests are contributing to or helping mitigate climate change.",
      note: "Balance between forest emissions and removals at the selected canopy density.",
      unit: "tCO2e/ha",
    },
  },
  // Land GHG Monitoring System (LGMS) — one real dataset (backend
  // land_ghg_inventory.yml, dataset_id 12), matching project-zeno PR #830's
  // five declared layers: `lgms` (this card's own default, total net flux),
  // `lulucf`, `agriculture`, `cropland`, and `livestock`. The approved Figma
  // catalog design (PZB-1346) mocks only the first two as "supporting
  // layers", but all five sector layers exist and are surfaced here.
  {
    dataset_id: DATASET_IDS.lgms,
    dataset_name: "Land GHG Monitoring System (LGMS)",
    shortName: "LGMS net flux",
    featureFlag: NET_FLUX_FEATURE_FLAG,
    data_layer: "Land GHG Monitoring System (LGMS)",
    context_layer: null,
    img: "/dataset_card_lgms_net_flux.webp",
    cadence: "annual",
    resolution: "reported per admin area",
    geographic_coverage: "global",
    provider: "WRI",
    defaultStartYear: 2016,
    defaultEndYear: 2024,
    categories: ["ghg-fluxes"],
    summary: LGMS_NET_FLUX_METADATA.summary,
    description: LGMS_NET_FLUX_METADATA.description,
    cautions: LGMS_NET_FLUX_METADATA.cautions,
    citation: LGMS_NET_FLUX_METADATA.citation,
    tile_url: lgmsTileUrl("lgms", "net"),
    // Layer names match the backend catalog yml (land_ghg_inventory.yml)
    // exactly — the legend and the Data Catalog panel resolve entries by
    // `layer.name`, so a mismatch here silently falls back to the card's
    // dataset-level legend/metadata. `layers[0]` ("lgms") is this card's own
    // default layer, shown by the card's own toggle; `layers[1:]` are the
    // "supporting layers" the Data Catalog panel discloses underneath it.
    layers: [
      {
        name: "lgms",
        tile_url: lgmsTileUrl("lgms", "net"),
        legend: lgmsNetFluxLegend(
          "LGMS total net GHG flux",
          "The balance of emissions and removals across every LGMS sector, so a single layer shows whether land is a net source or a net sink.",
          "Per-pixel annual net GHG flux in Mg CO2e/yr. Brown is a net source, teal a net sink."
        ),
      },
      {
        name: "lulucf",
        title: "LGMS LULUCF net GHG flux",
        img: "/dataset_card_lgms_lulucf.webp",
        // The LGMS tile endpoint caps at z12 and 422s above it.
        cadence: "annual",
        resolution: "30 m",
        geographic_coverage: "global",
        provider: "WRI",
        summary: LGMS_LULUCF_METADATA.summary,
        description: LGMS_LULUCF_METADATA.description,
        cautions: LGMS_LULUCF_METADATA.cautions,
        citation: LGMS_LULUCF_METADATA.citation,
        tile_url: lgmsTileUrl("lulucf", "net"),
        legend: lgmsNetFluxLegend(
          "LGMS LULUCF net GHG flux (2016-2024)",
          "This layer maps the average annual net GHG flux from land use and land-use change. It includes gross emissions (positive) and removals (negative) by vegetation, mineral soil, and organic soil. Minimum (removals) and maximum (emissions) values on the legend represent 0.01 and 99.99 percentiles of flux pixels, respectively; true minimum and maximum values may be substantially higher.",
          "Average annual net GHG flux from vegetation and soil due to land use and land-use change. Net flux is the difference between gross emissions and gross removals."
        ),
      },
      {
        name: "agriculture",
        title: "LGMS agriculture emissions",
        img: "/dataset_card_lgms_agriculture.webp",
        cadence: "annual",
        resolution: "30 m",
        geographic_coverage: "global",
        provider: "WRI",
        summary: LGMS_AGRICULTURE_METADATA.summary,
        description: LGMS_AGRICULTURE_METADATA.description,
        cautions: LGMS_AGRICULTURE_METADATA.cautions,
        citation: LGMS_AGRICULTURE_METADATA.citation,
        tile_url: lgmsTileUrl("agriculture", "gross_emissions"),
        legend: lgmsEmissionsLegend(
          "LGMS agriculture emissions (2020)",
          "This layer maps the GHG emissions (CH4, N2O) from agriculture, including cropland management and livestock. The maximum value on the legend represents the 99.99 percentile of emissions pixels; the true maximum value may be substantially higher.",
          "Gross GHG emissions from agriculture, including cropland management and livestock.",
          26
        ),
      },
      {
        name: "cropland",
        title: "LGMS cropland management emissions",
        img: "/dataset_card_lgms_cropland.webp",
        cadence: "annual",
        resolution: "30 m",
        geographic_coverage: "global",
        provider: "WRI",
        summary: LGMS_CROPLAND_METADATA.summary,
        description: LGMS_CROPLAND_METADATA.description,
        cautions: LGMS_CROPLAND_METADATA.cautions,
        citation: LGMS_CROPLAND_METADATA.citation,
        tile_url: lgmsTileUrl("cropland", "gross_emissions"),
        legend: lgmsEmissionsLegend(
          "LGMS cropland management emissions (2020)",
          "This layer maps the GHG emissions (CH4, N2O) from cropland management, including manure application, fertilizer application, rice cultivation, and crop residue decomposition. The maximum value on the legend represents the 99.99 percentile of emissions pixels; the true maximum value may be substantially higher.",
          "Gross GHG emissions from cropland management, including manure application, fertilizer application, crop residue decomposition, and rice cultivation.",
          23
        ),
      },
      {
        name: "livestock",
        title: "LGMS livestock emissions",
        img: "/dataset_card_lgms_livestock.webp",
        cadence: "annual",
        resolution: "30 m",
        geographic_coverage: "global",
        provider: "WRI",
        summary: LGMS_LIVESTOCK_METADATA.summary,
        description: LGMS_LIVESTOCK_METADATA.description,
        cautions: LGMS_LIVESTOCK_METADATA.cautions,
        citation: LGMS_LIVESTOCK_METADATA.citation,
        tile_url: lgmsTileUrl("livestock", "gross_emissions"),
        legend: lgmsEmissionsLegend(
          "LGMS livestock emissions (2020)",
          "This layer maps the GHG emissions (CH4, N2O) from livestock, including monogastrics and ruminants. The maximum value on the legend represents the 99.99 percentile of emissions pixels; the true maximum value may be substantially higher.",
          "Gross GHG emissions from livestock, including monogastrics and ruminants.",
          14
        ),
      },
    ],
    legend: lgmsNetFluxLegend(
      "LGMS total net GHG flux (2016-2024)",
      "This layer maps the average annual net GHG flux from land use, land-use change, and agriculture. It includes gross emissions (positive) and removals (negative) by vegetation, mineral soil, organic soil, cropland management, and livestock. Minimum (removals) and maximum (emissions) values on the legend represent 0.01 and 99.99 percentiles of flux pixels, respectively; true minimum and maximum values may be substantially higher.",
      "Average annual net GHG flux from land use, land-use change, and agriculture. Net flux is the difference between gross emissions and gross removals."
    ),
  },
];

/**
 * The catalogue cards keyed by id. Distinct from `DATASET_BY_ID`, which holds
 * the `DatasetInfo` the agent exchanges — that projection drops the card-only
 * fields, so anything reading a card's own configuration (its declared
 * coverage, its categories) has to come through here.
 */
export const DATASET_CARD_BY_ID: Record<number, DatasetCardConfig> =
  Object.fromEntries(DATASET_CARDS.map((c) => [c.dataset_id, c]));

const DATASET_CARD_DISPLAY_ORDER: number[] = [
  11, // Integrated alerts
  4, // Tree cover loss
  10, // TCL from fires
  8, // TCL by driver
  1, // Global land cover
  2, // Grasslands
  3, // SBTN Natural lands
  5, // Tree cover gain
  7, // Tree cover
  101, // Intact Forest Landscapes
  100, // Primary Forests
  12, // LGMS
  6, // Forest GHG net flux
];

export const ORDERED_DATASET_CARDS: (DatasetCardConfig & { img?: string })[] =
  DATASET_CARD_DISPLAY_ORDER.map((id) => DATASET_CARD_BY_ID[id]);

// Defaults applied to DatasetInfo when not provided by cards
const DEFAULT_DATASET_FIELDS: Omit<
  DatasetInfo,
  "dataset_id" | "dataset_name" | "description"
> = {
  source: "",
  data_layer: "",
  tile_url: "",
  context_layer: "",
  threshold: null,
  methodology: "",
  cautions: "",
  citation: "",
  reason: "", // for compatibility with LayerCardItem
};

export const DATASETS: DatasetInfo[] = DATASET_CARDS.map(
  ({
    dataset_id,
    dataset_name,
    context_layer,
    description,
    tile_url,
    layers,
    data_layer,
    threshold,
  }) => ({
    ...DEFAULT_DATASET_FIELDS,
    dataset_id,
    dataset_name,
    description,
    reason: description, // for compatibility with LayerCardItem
    data_layer: (data_layer ?? DEFAULT_DATASET_FIELDS.data_layer) as string,
    // tile_url mirrors layers[0] when the card declares multiple layers, so
    // legacy single-tile_url readers still see a sensible default.
    tile_url: (layers?.[0]?.tile_url ??
      tile_url ??
      DEFAULT_DATASET_FIELDS.tile_url) as string,
    layers: layers?.map(({ name, tile_url: url }) => ({
      name,
      tile_url: url,
    })),
    context_layer: (context_layer ?? DEFAULT_DATASET_FIELDS.context_layer) as
      | string
      | null,
    threshold: (threshold ?? DEFAULT_DATASET_FIELDS.threshold) as number | null,
  })
);

export const DATASET_BY_ID: Record<number, DatasetInfo> = Object.fromEntries(
  DATASETS.map((d) => [d.dataset_id, d])
);

// Full dataset_name -> short label, for the datasets that define one. Keyed by
// name (not id) because the only handle available at chip-build time is the
// name string (dataset.dataset_name or a layer's layerName).
const DATASET_SHORTNAME_BY_NAME: Record<string, string> = Object.fromEntries(
  DATASET_CARDS.filter((c) => c.shortName).map((c) => [
    c.dataset_name,
    c.shortName as string,
  ])
);

/**
 * Returns the short label for a dataset name when one is defined, otherwise the
 * original name unchanged. Long unmapped names still truncate at the chip.
 */
export function shortDatasetName(name: string): string {
  return DATASET_SHORTNAME_BY_NAME[name] ?? name;
}

// Datasets with no analytics endpoint — they can be shown on the map but never
// analysed, so the analysis CTAs must skip them.
const VIEW_ONLY_DATASET_IDS: ReadonlySet<number> = new Set(
  DATASET_CARDS.filter((c) => c.viewOnly).map((c) => c.dataset_id)
);

/** Whether a dataset is contextual-only (badged VIEW ONLY, not analysable). */
export function isViewOnlyDataset(datasetId: number): boolean {
  return VIEW_ONLY_DATASET_IDS.has(datasetId);
}
