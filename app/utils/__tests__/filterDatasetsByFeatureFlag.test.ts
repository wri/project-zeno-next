import { describe, expect, it } from "vitest";

import {
  DATASET_CARDS,
  DATASET_IDS,
  ORDERED_DATASET_CARDS,
  NET_FLUX_FEATURE_FLAG,
  isViewOnlyDataset,
  type DatasetCardConfig,
} from "@/app/constants/datasets";
import { VIIRS_FEATURE_FLAG } from "@/src/shared/lib/feature-flags";
import { filterDatasetsByFeatureFlag } from "@/app/utils/filterDatasetsByFeatureFlag";
import { legendSymbology } from "@/app/components/legend/legendModel";

const IFL_DATASET_ID = 101;
const LGMS_DATASET_ID = 12;

const sample: DatasetCardConfig[] = [
  {
    dataset_id: 1,
    layerKey: "test-1",
    dataset_name: "Ungated",
    description: "",
  },
  {
    dataset_id: 2,
    layerKey: "test-2",
    dataset_name: "Gated",
    description: "",
    featureFlag: "hidden",
  },
];

describe("filterDatasetsByFeatureFlag", () => {
  it("keeps ungated cards and drops gated ones when no flag is on", () => {
    expect(
      filterDatasetsByFeatureFlag(sample, new Set()).map((c) => c.dataset_id)
    ).toEqual([1]);
  });

  it("keeps a gated card once its flag is on", () => {
    expect(
      filterDatasetsByFeatureFlag(sample, new Set(["hidden"])).map(
        (c) => c.dataset_id
      )
    ).toEqual([1, 2]);
  });

  it("ignores unrelated flags", () => {
    expect(
      filterDatasetsByFeatureFlag(sample, new Set(["other"])).map(
        (c) => c.dataset_id
      )
    ).toEqual([1]);
  });
});

describe("Intact Forest Landscapes catalogue card", () => {
  const ifl = DATASET_CARDS.find((c) => c.dataset_id === IFL_DATASET_ID);

  it("is registered in the catalogue", () => {
    expect(ifl).toBeDefined();
    expect(ifl!.dataset_name).toBe("Intact Forest Landscapes");
  });

  it("is listed in the catalogue without any feature flag", () => {
    expect(ifl!.featureFlag).toBeUndefined();
    const visible = filterDatasetsByFeatureFlag(DATASET_CARDS, new Set());
    expect(visible.some((c) => c.dataset_id === IFL_DATASET_ID)).toBe(true);
  });

  it("has a catalogue thumbnail", () => {
    expect(ifl!.img).toBe("/dataset_card_intact_forest.webp");
  });

  it("is flagged view-only so it renders the VIEW ONLY badge", () => {
    expect(ifl!.viewOnly).toBe(true);
    expect(isViewOnlyDataset(IFL_DATASET_ID)).toBe(true);
  });

  it("carries a raster tile url and the shared IFL legend swatches", () => {
    expect(ifl!.tile_url).toContain("ifl_intact_forest_landscapes");
    expect(ifl!.legend?.type).toBe("symbol");
    expect(ifl!.legend?.items?.[0]).toEqual({
      label: "datasets.intactForest.legend.extent",
      color: "#5C8C50",
    });
  });

  it("leaves analysable datasets unflagged", () => {
    // Tree cover loss — the default landing layer — must stay analysable.
    expect(isViewOnlyDataset(4)).toBe(false);
  });
});

describe("the LGMS dataset card", () => {
  const lgms = DATASET_CARDS.find((c) => c.dataset_id === LGMS_DATASET_ID);

  it("is registered in the catalogue", () => {
    expect(lgms).toBeDefined();
    expect(lgms!.dataset_name).toBe("Land GHG Monitoring System (LGMS)");
  });

  it("is hidden from the catalogue until ?ff=net-flux is set", () => {
    const withoutFlag = filterDatasetsByFeatureFlag(DATASET_CARDS, new Set());
    expect(withoutFlag.some((c) => c.dataset_id === LGMS_DATASET_ID)).toBe(
      false
    );

    // An unrelated flag must not reveal it either.
    const otherFlag = filterDatasetsByFeatureFlag(
      DATASET_CARDS,
      new Set(["unrelated"])
    );
    expect(otherFlag.some((c) => c.dataset_id === LGMS_DATASET_ID)).toBe(false);

    const withFlag = filterDatasetsByFeatureFlag(
      DATASET_CARDS,
      new Set([NET_FLUX_FEATURE_FLAG])
    );
    expect(withFlag.some((c) => c.dataset_id === LGMS_DATASET_ID)).toBe(true);
  });
});

describe("the catalogue display order", () => {
  it("gives every dataset card a place, or the picker never lists it", () => {
    const ordered = new Set(ORDERED_DATASET_CARDS.map((c) => c.dataset_id));
    const missing = DATASET_CARDS.filter((c) => !ordered.has(c.dataset_id));
    expect(missing.map((c) => c.dataset_name)).toEqual([]);
  });
});

describe("the VIIRS fire alerts card", () => {
  const viirs = DATASET_CARDS.find(
    (c) => c.dataset_id === DATASET_IDS.viirsFireAlerts
  )!;
  const isListed = (flags: string[]) =>
    filterDatasetsByFeatureFlag(DATASET_CARDS, new Set(flags)).some(
      (c) => c.dataset_id === DATASET_IDS.viirsFireAlerts
    );

  it("is listed only while ?ff=viirs is set", () => {
    expect(isListed([])).toBe(false);
    expect(isListed(["unrelated"])).toBe(false);
    expect(isListed([VIIRS_FEATURE_FLAG])).toBe(true);
  });

  it("is view-only, as the agent does not offer VIIRS", () => {
    expect(isViewOnlyDataset(DATASET_IDS.viirsFireAlerts)).toBe(true);
  });

  it("draws only high-confidence alerts, over the tiles' own date range", () => {
    expect(viirs.tile_url).toContain("high_confidence_only=true");
    expect(viirs.tile_url).not.toContain("start_date");
    expect(viirs.defaultDateRangeUrl).toContain("default_date_range");
  });

  it("labels the legend with its confidence, alert density and source", () => {
    const symbology = legendSymbology(viirs.legend!);

    expect(viirs.legend?.title).toBe("VIIRS fire alerts (high confidence)");
    expect(symbology).toMatchObject({
      kind: "sequential",
      minLabel: "1",
      maxLabel: "16+",
    });
    expect(viirs.legend?.note).toBe("Source: NASA FIRMS, VIIRS NOAA-20.");
  });

  it("shows its dates as days, as alerts move daily", () => {
    expect(viirs.legendPeriod).toBe("days");
  });
});

describe("the LGMS supporting layers", () => {
  const lgms = DATASET_CARDS.find((c) => c.dataset_id === LGMS_DATASET_ID)!;
  // layers[0] ("lgms") is the card's own default layer; layers[1:] are the
  // "supporting layers" the Data Catalog panel discloses underneath it —
  // no more standalone sibling dataset cards (backend PR #830, PZB-1346).
  const supportingLayers = lgms.layers!.slice(1);

  it("declares one layer per sector, no standalone cards", () => {
    expect(supportingLayers.map((l) => l.title)).toEqual([
      "LGMS LULUCF net GHG flux",
      "LGMS agriculture emissions",
      "LGMS cropland management emissions",
      "LGMS livestock emissions",
    ]);
    expect(DATASET_CARDS.some((c) => [14, 15, 16].includes(c.dataset_id))).toBe(
      false
    );
  });

  // The tile server rejects any other `flux_type` with a 422 and the layer
  // then silently never paints, so the exact spelling is worth pinning.
  it("requests each sector with the flux_type the tile server accepts", () => {
    expect(supportingLayers.map((l) => l.tile_url)).toEqual([
      expect.stringContaining("?layer=lulucf&flux_type=net"),
      expect.stringContaining("?layer=agriculture&flux_type=gross_emissions"),
      expect.stringContaining("?layer=cropland&flux_type=gross_emissions"),
      expect.stringContaining("?layer=livestock&flux_type=gross_emissions"),
    ]);
    for (const layer of supportingLayers) {
      expect(layer.tile_url).not.toContain("flux_type=net_flux");
    }
  });

  it("gives every layer a legend the map legend can render", () => {
    for (const layer of lgms.layers!) {
      const legend = layer.legend!;
      expect(legend).toBeDefined();
      expect(["divergent", "sequential"]).toContain(legend.type);
      // The ramp legends label only their two end stops.
      expect(legend.items?.[0]?.label).toBeTruthy();
      expect(legend.items?.[legend.items.length - 1]?.label).toBeTruthy();
    }
  });
});
