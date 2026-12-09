import { afterEach, describe, it, expect, vi } from "vitest";
import { toFeatureCollection } from "../../lib/search";
import { droppedByLimits, failedSearch, findScenes } from "../find-scenes";

describe("findScenes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not search an AOI that spreads over more than the limit", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    // A thin strip from (0, 0) to (3, 3): a few km² of its own, but it
    // spreads over a 3° × 3° box of about 110,000 km².
    const strip = toFeatureCollection([
      {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [3, 3],
            [3, 3.01],
            [0, 0.01],
            [0, 0],
          ],
        ],
      },
    ]);
    const result = await findScenes(
      {
        aois: [{ source: "custom", srcId: "strip" }],
        aoiNames: ["Strip"],
        targetDate: "2026-06-15",
        windowDays: 7,
        maxCloudCover: 50,
        maxItems: 50,
        sort: "cloud",
      },
      strip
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
