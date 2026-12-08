import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
// layerManagerSlice lazily imports chatStore to fold layer changes into the
// sent context; stub it so that import can't outlive the test environment.
vi.mock("@/app/store/chatStore", () => ({
  default: { getState: () => ({ includeLayerInContext: () => {} }) },
}));

import { apiFetch } from "@/src/shared/api/api-client";
import useMapStore from "@/app/store/mapStore";
import { useSelectionStore } from "@/src/features/analysis";
import { addUploadedAreasToMap } from "../addUploadedAreasToMap";

const mockedFetch = vi.mocked(apiFetch);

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

// An uploaded feature is stored as it came: here a two-part MultiPolygon.
const uploaded = {
  id: "a1",
  user_id: "u1",
  name: "Two islands",
  geometries: [
    {
      type: "MultiPolygon",
      coordinates: [square(0).coordinates, square(5).coordinates],
    },
  ],
  created_at: "2026-12-04T00:00:00Z",
  updated_at: "2026-12-04T00:00:00Z",
};

describe("addUploadedAreasToMap", () => {
  const flyToGeoJson = vi.fn();

  beforeEach(() => {
    mockedFetch.mockReset();
    flyToGeoJson.mockReset();
    useMapStore.setState({
      layers: [],
      geoJsonRegistry: [],
      analysisSelection: null,
      flyToGeoJson,
    });
    useSelectionStore.getState().clear();
  });

  it("fetches one uploaded area and draws it, visible and flown to", async () => {
    mockedFetch.mockResolvedValue(
      new Response(JSON.stringify(uploaded), { status: 200 })
    );

    const drawn = await addUploadedAreasToMap([
      { id: "a1", name: "Two islands" },
    ]);

    expect(drawn).toBe(true);
    expect(mockedFetch).toHaveBeenCalledWith("/api/custom_areas/a1");
    expect(useMapStore.getState().layers).toEqual([
      expect.objectContaining({ id: "a1", name: "Two islands", visible: true }),
    ]);
    expect(flyToGeoJson).toHaveBeenCalledTimes(1);
  });

  it("leaves several uploaded areas in the list without fetching them", async () => {
    const drawn = await addUploadedAreasToMap([
      { id: "a1", name: "North" },
      { id: "a2", name: "South" },
    ]);

    expect(drawn).toBe(false);
    expect(mockedFetch).not.toHaveBeenCalled();
    expect(useMapStore.getState().layers).toEqual([]);
  });

  it("falls back to the list when the one area can't be fetched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockedFetch.mockResolvedValue(new Response("{}", { status: 500 }));

    const drawn = await addUploadedAreasToMap([{ id: "a1", name: "North" }]);

    expect(drawn).toBe(false);
    expect(useMapStore.getState().layers).toEqual([]);
  });
});
