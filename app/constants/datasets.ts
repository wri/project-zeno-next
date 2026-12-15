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
   * Endpoint returning the date range the card's tiles draw when given no
   * dates, for near-real-time tiles whose range moves daily. The legend shows
   * it when the layer has no dates of its own.
   */
  defaultDateRangeUrl?: string;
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
  viirsFireAlerts: 13,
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

/** Feature flag gating the VIIRS fire alerts while they are built. Opt in with `?ff=viirs`. */
export const VIIRS_FEATURE_FLAG = "viirs";

const VIIRS_TILES =
  "https://tiles.globalforestwatch.org/nasa_viirs_fire_alerts/datashader";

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
      "Integrated Alerts aggregates near-real-time deforestation and vegetation disturbance alerts from DIST-ALERT, GLAD-L, GLAD-S2, and RADD into a single 10-meter global layer. Alerts are classified by confidence level: low, high, and highest.",
    methodology:
      "The integrated layer combines DIST-ALERT, GLAD-L, GLAD-S2, and RADD alerts on a common 10-meter grid, avoiding double counting of overlapping alerts by classifying them at a higher confidence level. Alerts from multiple systems within 180 days are treated as a single event.",
    citation:
      '"Global Integrated Disturbance Alerts". UMD/GLAD and WUR, accessed through Global Forest Watch.',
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
      "This Global Land Cover dataset is a combination of two global datasets: the GLAD Land Cover and Land Use Change annual data and the Global Pasture Watch Grassland Class Collection 2 Cultivated Grasslands annual data. This combination is annual from 2015 through 2024. This dataset shows land covers and uses including: bare ground and sparsevegetation, short vegetation, tree cover, wetlands, water, snow/ice, cropland, cultivated grasslands, and built-up land.",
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
      "Annual 30 m maps of global natural/semi-natural grassland extent from 2000 to 2022. This dataset defines grasslands very broadly such that they encompass grasslands, shrublands, and savannas by including any land cover type which contains at least 30% of dry or wet low vegetation, dominated by grasses and forbs (less than 3 meters) and a: maximum of 50% tree canopy cover (greater than 5 meters), a maximum of 70% of other woody vegetation (scrubs and open shrubland), and a maximum of 50% active cropland cover in mosaic landscapes of cropland & other vegetation.",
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
    description: SBTN_NATURAL_LANDS_DESCRIPTION,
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
      "Tree Cover Loss (Hansen/UMD/GLAD) maps annual global forest loss from 2001 to 2025 at 30-meter resolution using Landsat satellite imagery. It detects stand-replacement disturbances in vegetation over 5 meters tall, including natural forests and plantations. The dataset supports monitoring annual tree cover loss and deforestation trends, fire impacts, and forestry practices, and is widely used for conservation, land-use planning, and environmental policy analysis.",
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
      "Shows the primary driver or cause of tree cover loss over the entire range 2001-2025. Driver classes are permanent agriculture, hard commodities, shifting cultivation, logging, wildfire, settlements & infrastructure, and other natural disturbances.",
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
      "Tree Cover Gain (Hansen/UMD/GLAD) identifies areas where new tree canopy was established between 2000 and 2012 at 30-meter resolution, using Landsat 7 imagery. It captures both  natural forest regrowth and tree plantation cycles, and is useful for tracking large-scale forest recovery trends. Users should note that it is a cumulative layer and should not be combined directly with loss or tree cover data to calculate net change.",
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
      "Tree Cover provides global percent tree canopy cover at 30-meter resolution for the year 2000 based on Landsat 7 imagery. It represents the density of vegetation over 5 meters tall, including both natural forests and plantations. This dataset is useful for establishing historical baselines and comparing tree cover density across different landscapes.",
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
      "Tree Cover Loss due to Fires (Hansen/UMD/GLAD) maps annual global tree cover loss attributed to fire from 2001 to 2025 at 30-meter resolution. This subset of the broader Tree Cover Loss dataset isolates fire-driven stand-replacement disturbances in vegetation over 5 meters tall, helping users understand where fire is a dominant driver of forest loss.",
    tile_url:
      "https://tiles.globalforestwatch.org/umd_tree_cover_loss_from_fires/latest/dynamic/{z}/{x}/{y}.png?tree_cover_density_threshold=30&render_type=true_color",
    methodology:
      "Tree cover loss due to fires is derived by overlaying the Hansen/UMD/GLAD global annual tree cover loss dataset with the MCD64A1 burned area product (MODIS). A tree cover loss pixel (30 m) is attributed to fire when a MODIS burned area detection occurs within the same 500 m grid cell and calendar year. Only stand-replacement disturbances in woody vegetation taller than 5 m are included, at the selected canopy density threshold.",
    citation:
      'Hansen, M. C., P. V. Potapov, R. Moore, M. Hancher, S. A. Turubanova, A. Tyukavina, D. Thau, S. V. Stehman, S. J. Goetz, T. R. Loveland, A. Kommareddy, A. Egorov, L. Chini, C. O. Justice, and J. R. G. Townshend. 2013. "High-Resolution Global Maps of 21st-Century Forest Cover Change." *Science* 342 (6160): 850–53. https://doi.org/10.1126/science.1244693',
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
    dataset_id: DATASET_IDS.viirsFireAlerts,
    dataset_name: "VIIRS fire alerts",
    shortName: "VIIRS fire alerts",
    featureFlag: VIIRS_FEATURE_FLAG,
    viewOnly: true,
    context_layer: null,
    img: "/dataset_card_tree_cover_loss.webp",
    cadence: "daily",
    legendPeriod: "days",
    resolution: "375 m",
    geographic_coverage: "global",
    provider: "NASA FIRMS",
    categories: ["wildfires"],
    description:
      "VIIRS fire alerts are near-real-time active fire detections from the VIIRS sensor on the NOAA-20 satellite, distributed by NASA FIRMS. Each alert marks a 375-meter pixel where a fire or other thermal anomaly was burning when the satellite passed overhead. The map shows high-confidence alerts from the last 30 days.",
    cautions:
      "An alert shows heat at the time of a satellite pass, not burned area, and can come from other hot sources such as gas flares or industrial sites. Clouds and smoke can hide fires, and short-lived fires between passes are missed.",
    citation:
      "NASA FIRMS. VIIRS NOAA-20 375 m Active Fire product (VJ114IMGTDL_NRT). https://earthdata.nasa.gov/firms",
    tile_url: `${VIIRS_TILES}/dynamic/{z}/{x}/{y}.png?high_confidence_only=true`,
    defaultDateRangeUrl: `${VIIRS_TILES}/default_date_range`,
    legend: {
      title: "VIIRS fire alerts (high confidence)",
      color: "#FFCC00",
      // The tiles' dot colours for 1, 2, 4, 8 and 16 or more alerts close together
      items: [
        { color: "#FFCC00", label: { text: "1" } },
        { color: "#F76000" },
        { color: "#FF0000" },
        { color: "#B51212" },
        { color: "#000000", label: { text: "16+" } },
      ],
      type: "sequential",
      info: "Active fires detected by the VIIRS sensor on NOAA-20 in the last 30 days, high-confidence detections only.",
      note: "Source: NASA FIRMS, VIIRS NOAA-20.",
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
      "Maps the balance between emissions from forest disturbances and carbon removals from forest growth between 2001 and 2025, using a globally consistent model. This dataset supports climate reporting, forest-based mitigation strategies, and greenhouse gas inventories by identifying where forests are contributing to or helping mitigate climate change.",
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
  13, // VIIRS fire alerts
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
