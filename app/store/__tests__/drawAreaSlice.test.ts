import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TerraDraw } from "terra-draw";

import useMapStore from "../mapStore";
import type { PendingDrawnArea } from "../drawAreaSlice";

const terraDraw = {
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  setMode: vi.fn(),
} as unknown as TerraDraw;

function pending(name: string): PendingDrawnArea {
  return {
    geometry: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Polygon", coordinates: [] },
          properties: {},
        },
      ],
    },
    bbox: [0, 0, 1, 1],
    name,
  };
}

describe("drawAreaSlice — confirmDrawing", () => {
  beforeEach(() => {
    useMapStore.setState({
      terraDraw,
      isDrawingMode: true,
      pendingDrawnArea: pending("First"),
      createAreaFn: null,
    });
  });

  it("saves every shape of a drawing as one area", async () => {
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
    const createAreaFn = vi.fn().mockResolvedValue({});
    useMapStore.setState({
      createAreaFn,
      pendingDrawnArea: {
        geometry: {
          type: "FeatureCollection",
          features: [square(0), square(5)].map((geometry) => ({
            type: "Feature",
            geometry,
            properties: {},
          })),
        },
        bbox: [0, 0, 6, 1],
        name: "Two fields",
      },
    });

    await useMapStore.getState().confirmDrawing();

    expect(createAreaFn).toHaveBeenCalledWith({
      name: "Two fields",
      geometries: [square(0), square(5)],
    });
  });

  it("ends the drawing once the save settles", async () => {
    const created = { id: "a1", name: "First", geometries: [] };
    useMapStore.setState({ createAreaFn: vi.fn().mockResolvedValue(created) });

    const result = await useMapStore.getState().confirmDrawing();

    expect(result).toEqual(created);
    expect(useMapStore.getState().isDrawingMode).toBe(false);
    expect(useMapStore.getState().pendingDrawnArea).toBeNull();
  });

  it("leaves a drawing started during the save alone", async () => {
    let resolve!: (v: unknown) => void;
    useMapStore.setState({
      createAreaFn: vi.fn(() => new Promise((r) => (resolve = r))),
    } as never);

    const saving = useMapStore.getState().confirmDrawing();
    useMapStore.getState().startDrawing();
    const second = pending("Second");
    useMapStore.setState({ pendingDrawnArea: second });
    resolve({ id: "a1", name: "First", geometries: [] });
    await saving;

    expect(useMapStore.getState().isDrawingMode).toBe(true);
    expect(useMapStore.getState().pendingDrawnArea).toBe(second);
  });
});
