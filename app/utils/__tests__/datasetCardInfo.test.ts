import { describe, expect, it } from "vitest";

import {
  DATASET_CARD_BY_ID,
  type DatasetCardConfig,
} from "@/app/constants/datasets";
import {
  datasetCardInfo,
  supportingLayersOf,
  withCardFacts,
} from "@/app/utils/datasetCardInfo";

const card: DatasetCardConfig = {
  dataset_id: 99,
  layerKey: "test-99",
  dataset_name: "Sectors",
  description: "The whole dataset",
  img: "/card.webp",
  cadence: "annual",
  resolution: "reported per admin area",
  geographic_coverage: "global",
  provider: "WRI",
  layers: [
    { name: "total", tile_url: "https://tiles.example.org/total" },
    {
      name: "farms",
      title: "Farm emissions",
      tile_url: "https://tiles.example.org/farms",
      img: "/farms.webp",
      summary: "Farms only",
      description: "Emissions from farms",
      cautions: "Modelled",
      citation: "Someone 2026",
      resolution: "10 km",
    },
  ],
};

describe("supportingLayersOf", () => {
  it("lists every layer after the card's own, and none for a card without layers", () => {
    expect(supportingLayersOf(card).map((l) => l.name)).toEqual(["farms"]);
    expect(supportingLayersOf({ ...card, layers: undefined })).toEqual([]);
  });
});

describe("withCardFacts", () => {
  it("keeps the details' own facts and takes the missing ones from the card", () => {
    const details = { dataset_name: "Sectors", resolution: "1 km" };

    expect(withCardFacts(details, card)).toEqual({
      dataset_name: "Sectors",
      resolution: "1 km",
      cadence: "annual",
      geographic_coverage: "global",
      provider: "WRI",
    });
  });

  it("leaves the details as they are when there is no card", () => {
    const details = { dataset_name: "Unknown", provider: "WRI" };

    expect(withCardFacts(details, undefined)).toEqual(details);
  });
});

describe("datasetCardInfo", () => {
  it("shows the card itself with its image", () => {
    expect(datasetCardInfo(card)).toEqual({ dataset: card, img: card.img });
  });

  it("shows the card for its own default layer and for unknown names", () => {
    expect(datasetCardInfo(card, "total").dataset).toBe(card);
    expect(datasetCardInfo(card, "mystery").dataset).toBe(card);
  });

  it("shows a supporting layer's own copy, taking the card's missing facts", () => {
    expect(datasetCardInfo(card, "farms")).toEqual({
      dataset: {
        dataset_name: "Farm emissions",
        summary: "Farms only",
        description: "Emissions from farms",
        cautions: "Modelled",
        citation: "Someone 2026",
        cadence: "annual",
        resolution: "10 km",
        geographic_coverage: "global",
        provider: "WRI",
      },
      img: "/farms.webp",
    });
  });

  it("gives each LGMS supporting layer its own title and copy", () => {
    const lgms = DATASET_CARD_BY_ID[12];
    const { dataset } = datasetCardInfo(lgms, "lulucf");

    expect(dataset.dataset_name).toBe("LGMS LULUCF net GHG flux");
    expect(dataset.summary).not.toBe(lgms.summary);
    expect(dataset.resolution).toBe("30 m");
  });
});
