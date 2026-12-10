import { afterEach, describe, it, expect, vi } from "vitest";
import { toFeatureCollection } from "../../lib/search";
import { droppedByLimits, failedSearch, findScenes } from "../find-scenes";

describe("findScenes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not search an AOI that spreads over more than the limit", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    // A 3° × 3° square: about 110,000 km² at the equator.
    const square = toFeatureCollection([
      {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [3, 0],
            [3, 3],
            [0, 3],
            [0, 0],
          ],
        ],
      },
    ]);
    const result = await findScenes(
      {
        aois: [{ source: "custom", srcId: "square" }],
        aoiNames: ["Square"],
        targetDate: "2026-06-15",
        windowDays: 7,
        maxCloudCover: 50,
        maxItems: 50,
        sort: "cloud",
      },
      square
    );
    expect(result.status).toBe("too_large");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("droppedByLimits", () => {
  const scene = { id: "s" } as never;

  it("is true when the search found more scenes than the limits kept", () => {
    expect(droppedByLimits({ scenes: [scene, scene], found: 130 })).toBe(true);
  });

  it("is false when every scene found is kept", () => {
    expect(droppedByLimits({ scenes: [scene, scene], found: 2 })).toBe(false);
    expect(droppedByLimits(failedSearch("error"))).toBe(false);
  });
});
