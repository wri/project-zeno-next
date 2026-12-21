import { describe, expect, it } from "vitest";

import {
  DATASET_BY_ID,
  DATASET_CARDS,
  DATASET_IDS,
} from "@/app/constants/datasets";
import { analysableDataset } from "../analysableDataset";

const TCL_ID = DATASET_IDS.treeCoverLoss;
const viewOnlyCard = DATASET_CARDS.find((c) => c.viewOnly);
if (!viewOnlyCard) {
  throw new Error(
    "No view-only dataset in DATASET_CARDS to exercise the view-only cases"
  );
}
const viewOnlyId = viewOnlyCard.dataset_id;
const UNCATALOGUED_ID = 99999;

const layer = (
  datasetId: number | undefined,
  name: string,
  extra: { parentLayerId?: string } = {}
) => ({ datasetId, name, ...extra });

describe("analysableDataset", () => {
  it.each([
    ["no layers", []],
    ["only non-dataset layers", [layer(undefined, "Area")]],
    [
      "only a sub-layer",
      [layer(TCL_ID, "ctx", { parentLayerId: "dataset-9" })],
    ],
    ["only a view-only layer", [layer(viewOnlyId, "View only")]],
  ])("returns null for %s", (_label, layers) => {
    expect(analysableDataset(layers)).toBeNull();
  });

  it("skips sub-layers and view-only layers to pick the next dataset", () => {
    expect(
      analysableDataset([
        layer(UNCATALOGUED_ID, "ctx", { parentLayerId: "dataset-9" }),
        layer(viewOnlyId, "View only"),
        layer(TCL_ID, "Layer name"),
      ])?.id
    ).toBe(TCL_ID);
  });

  it("prefers the catalogue name over the layer name", () => {
    expect(analysableDataset([layer(TCL_ID, "Layer name")])).toEqual({
      id: TCL_ID,
      name: DATASET_BY_ID[TCL_ID].dataset_name,
    });
  });

  it("uses the layer name when the id is not in the catalogue", () => {
    expect(analysableDataset([layer(UNCATALOGUED_ID, "Custom layer")])).toEqual(
      { id: UNCATALOGUED_ID, name: "Custom layer" }
    );
  });
});
