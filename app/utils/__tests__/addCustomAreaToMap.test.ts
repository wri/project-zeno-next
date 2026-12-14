import { beforeEach, describe, expect, it, vi } from "vitest";

// layerManagerSlice lazily imports chatStore to fold layer changes into the
// sent context; stub it so that import can't outlive the test environment.
vi.mock("@/app/store/chatStore", () => ({
  default: { getState: () => ({ includeLayerInContext: () => {} }) },
}));

import useMapStore from "@/app/store/mapStore";
import { useSelectionStore } from "@/src/features/analysis";
import bbox from "@turf/bbox";
import { addCustomAreaToMap } from "../addCustomAreaToMap";

const square = (x: number): GeoJSON.Polygon => ({
  type: "Polygon",
  coordinates: [
    [
      [x, 0],
      [x, 1],
      [x + 1, 1],
      [x + 1, 0],
      [x, 0],
    ],
  ],
});

const area = { id: "a1", name: "Hidden Valley", geometries: [square(0)] };

describe("addCustomAreaToMap", () => {
  const flyToGeoJson = vi.fn();

  beforeEach(() => {
    flyToGeoJson.mockReset();
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      flyToGeoJson,
    });
    useSelectionStore.getState().clear();
  });

  it("adds the area as a visible layer keyed by its id, and flies to it", () => {
    addCustomAreaToMap(area);

    const { layers, geoJsonRegistry } = useMapStore.getState();
    expect(layers).toEqual([
      expect.objectContaining({
        id: "a1",
        name: "Hidden Valley",
        visible: true,
        featureRefs: [{ name: "Hidden Valley", source: "custom", srcId: "a1" }],
      }),
    ]);
    expect(geoJsonRegistry).toEqual([
      expect.objectContaining({
        ref: {
          name: "Hidden Valley",
          source: "custom",
          srcId: "a1",
        },
        srcId: "a1",
        subtype: "custom-area",
      }),
    ]);
    expect(flyToGeoJson).toHaveBeenCalledOnce();
  });

  // The selection is what both nudge triggers watch, as for a boundary click.
  it("publishes the area as the analysis selection", () => {
    addCustomAreaToMap(area);

    const expected = {
      name: "Hidden Valley",
      source: "custom",
      srcId: "a1",
      subtype: "custom-area",
    };
    expect(useMapStore.getState().analysisSelection).toEqual(expected);
    expect(useSelectionStore.getState().selection).toEqual(expected);
  });

  it("flies to the bounds of every part", () => {
    addCustomAreaToMap({ ...area, geometries: [square(0), square(5)] });

    // The fly-to target spans both parts, 0–1 and 5–6.
    expect(bbox(flyToGeoJson.mock.calls[0][0])).toEqual([0, 0, 6, 1]);
  });
});
