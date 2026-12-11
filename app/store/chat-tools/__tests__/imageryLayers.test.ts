import { describe, it, expect, beforeEach, vi } from "vitest";
import type { Layer } from "@/app/store/layerManagerSlice";
import {
  promoteImageryLayer,
  removeAllImagery,
  removeImageryCapture,
  restoreImagery,
  selectImageryCapture,
  setImageryOpacity,
} from "../imageryLayers";

// Stateful mapStore mock with the real slice's semantics for the calls
// promoteImageryLayer makes.
const mapState = {
  layers: [] as Layer[],
  removeLayer: vi.fn((id: string) => {
    mapState.layers = mapState.layers.filter((l) => l.id !== id);
  }),
  setLayerOpacity: vi.fn((id: string, opacity: number) => {
    mapState.layers = mapState.layers.map((l) =>
      l.id === id ? { ...l, opacity } : l
    );
  }),
  reorderLayers: vi.fn((ids: string[]) => {
    mapState.layers = ids
      .map((id) => mapState.layers.find((l) => l.id === id))
      .filter((l): l is Layer => !!l);
  }),
};
vi.mock("@/app/store/mapStore", () => ({
  default: {
    getState: () => mapState,
    setState: (update: (s: typeof mapState) => Partial<typeof mapState>) => {
      Object.assign(mapState, update(mapState));
    },
  },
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

  it("promoting a capture moves it to the top of the imagery group", () => {
    promoteImageryLayer("imagery-s2-old");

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

describe("remove all imagery and its undo", () => {
  const ids = () => mapState.layers.map((l) => l.id);

  beforeEach(() => {
    mapState.layers = [
      layer("area", true),
      { ...layer("imagery-planet", false), opacity: 0.4 },
      { ...layer("imagery-s2-new", true), opacity: 0.4 },
      { ...layer("imagery-s2-old", false), opacity: 0.4 },
      layer("dataset-4", true),
    ];
  });

  it("removes every capture and leaves the other layers", () => {
    const removed = removeAllImagery();

    expect(ids()).toEqual(["area", "dataset-4"]);
    expect(removed.layers.map((l) => l.id)).toEqual([
      "imagery-planet",
      "imagery-s2-new",
      "imagery-s2-old",
    ]);
  });

  it("sets every capture's opacity and leaves other layers alone", () => {
    setImageryOpacity(0.7);
    expect(
      Object.fromEntries(mapState.layers.map((l) => [l.id, l.opacity]))
    ).toEqual({
      area: undefined,
      "imagery-planet": 0.7,
      "imagery-s2-new": 0.7,
      "imagery-s2-old": 0.7,
      "dataset-4": undefined,
    });
  });

  it("puts every capture back in place, the same one live, same opacity", () => {
    const before = mapState.layers;

    restoreImagery(removeAllImagery());

    expect(mapState.layers).toEqual(before);
  });

  it("clamps the place when layers before the group went meanwhile", () => {
    const removed = removeAllImagery();
    mapState.layers = [layer("dataset-4", true)];

    restoreImagery(removed);

    expect(ids()).toEqual([
      "dataset-4",
      "imagery-planet",
      "imagery-s2-new",
      "imagery-s2-old",
    ]);
  });

  it("keeps a capture added since newest and live, the rest hidden under it", () => {
    const removed = removeAllImagery();
    mapState.layers = [...mapState.layers, layer("imagery-latest", true)];

    restoreImagery(removed);

    expect(ids()).toEqual([
      "area",
      "dataset-4",
      "imagery-latest",
      "imagery-planet",
      "imagery-s2-new",
      "imagery-s2-old",
    ]);
    expect(visibility()).toMatchObject({
      "imagery-latest": true,
      "imagery-planet": false,
      "imagery-s2-new": false,
      "imagery-s2-old": false,
    });
  });

  it("keeps a capture shown again since rather than its older copy", () => {
    const removed = removeAllImagery();
    const again = { ...layer("imagery-s2-old", true), opacity: 1 };
    mapState.layers = [...mapState.layers, again];

    restoreImagery(removed);

    expect(mapState.layers.filter((l) => l.id === "imagery-s2-old")).toEqual([
      again,
    ]);
  });
});
