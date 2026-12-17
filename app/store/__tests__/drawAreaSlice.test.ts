import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TerraDraw } from "terra-draw";

vi.mock("@/src/shared/api/api-client", () => ({
  apiFetch: vi.fn(async () => Response.json({ name: "Tiny Field" })),
}));

import useMapStore from "../mapStore";
import { calculateAreaKm2 } from "@/src/shared/lib/calculate-area-km2/calculate-area-km2";
import type { PendingDrawnArea } from "../drawAreaSlice";

const terraDraw = {
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  setMode: vi.fn(),
  getSnapshot: vi.fn(() => []),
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

describe("drawAreaSlice — completeDrawing", () => {
  // 10 m × 10 m at the equator: 0.01 ha.
  const side = 10 / 111_320;
  const tinySquare: GeoJSON.Polygon = {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [side, 0],
        [side, side],
        [0, side],
        [0, 0],
      ],
    ],
  };

  beforeEach(() => {
    vi.mocked(terraDraw.getSnapshot).mockReturnValue([
      { id: "f1", type: "Feature", geometry: tinySquare, properties: {} },
    ] as never);
    useMapStore.setState({
      terraDraw,
      isDrawingMode: true,
      pendingDrawnArea: null,
      validationError: null,
      flyToGeoJson: vi.fn(),
      createAreaFn: null,
    });
  });

  it("takes a 0.01 ha drawing to the confirm step and saves it", async () => {
    const area = calculateAreaKm2({
      type: "Feature",
      geometry: tinySquare,
      properties: {},
    });
    expect(area * 100).toBeCloseTo(0.01, 3); // km² → ha

    useMapStore.getState().completeDrawing();

    const { validationError, pendingDrawnArea } = useMapStore.getState();
    expect(validationError).toBeNull();
    expect(pendingDrawnArea?.geometry.features).toEqual([
      expect.objectContaining({ geometry: tinySquare }),
    ]);
    await vi.waitFor(() =>
      expect(useMapStore.getState().pendingDrawnArea?.name).toBe("Tiny Field")
    );
    expect(useMapStore.getState().isDrawingMode).toBe(true);

    const createAreaFn = vi.fn().mockResolvedValue({});
    useMapStore.setState({ createAreaFn });
    await useMapStore.getState().confirmDrawing();

    expect(createAreaFn).toHaveBeenCalledWith({
      name: "Tiny Field",
      geometries: [tinySquare],
    });
  });
});
