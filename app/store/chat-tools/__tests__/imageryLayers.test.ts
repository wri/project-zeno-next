import { describe, it, expect, beforeEach, vi } from "vitest";
import type { Layer } from "@/app/store/layerManagerSlice";
import {
  promoteImageryLayer,
  removeImageryCapture,
  selectImageryCapture,
} from "../imageryLayers";

// Stateful mapStore mock with the real slice's semantics for the calls
// promoteImageryLayer makes.
const mapState = {
  layers: [] as Layer[],
  setLayerVisibility: vi.fn((id: string, visible: boolean) => {
    mapState.layers = mapState.layers.map((l) =>
      l.id === id ? { ...l, visible } : l
    );
  }),
  removeLayer: vi.fn((id: string) => {
    mapState.layers = mapState.layers.filter((l) => l.id !== id);
  }),
  reorderLayers: vi.fn((ids: string[]) => {
    mapState.layers = ids
      .map((id) => mapState.layers.find((l) => l.id === id))
      .filter((l): l is Layer => !!l);
  }),
};
vi.mock("@/app/store/mapStore", () => ({
  default: { getState: () => mapState },
}));

const layer = (id: string, visible: boolean): Layer => ({
  id,
  name: id,
  type: "raster",
  visible,
});

const visibility = () =>
  Object.fromEntries(mapState.layers.map((l) => [l.id, l.visible]));

describe("imagery capture selection", () => {
  beforeEach(() => {
    mapState.layers = [
      layer("dataset-4", true),
      layer("imagery-planet", true),
      layer("imagery-s2-new", false),
      layer("imagery-s2-old", false),
    ];
  });

  it("picking a capture shows it and hides the others, in place", () => {
    selectImageryCapture("imagery-s2-old");

    expect(visibility()).toEqual({
      "dataset-4": true,
      "imagery-planet": false,
      "imagery-s2-new": false,
      "imagery-s2-old": true,
    });
    expect(mapState.layers.map((l) => l.id)).toEqual([
      "dataset-4",
      "imagery-planet",
      "imagery-s2-new",
      "imagery-s2-old",
    ]);
  });

  it("promoting a capture also moves it to the top of the imagery group", () => {
    promoteImageryLayer("imagery-s2-old");

    expect(visibility()).toEqual({
      "dataset-4": true,
      "imagery-planet": false,
      "imagery-s2-new": false,
      "imagery-s2-old": true,
    });
    expect(mapState.layers.map((l) => l.id)).toEqual([
      "dataset-4",
      "imagery-s2-old",
      "imagery-planet",
      "imagery-s2-new",
    ]);
  });

  it("removing the capture on the map shows the newest remaining one", () => {
    removeImageryCapture("imagery-planet");

    expect(visibility()).toEqual({
      "dataset-4": true,
      "imagery-s2-new": true,
      "imagery-s2-old": false,
    });
  });

  it("removing a hidden capture leaves the capture on the map", () => {
    removeImageryCapture("imagery-s2-old");

    expect(visibility()).toEqual({
      "dataset-4": true,
      "imagery-planet": true,
      "imagery-s2-new": false,
    });
  });
});
