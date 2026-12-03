import { describe, it, expect } from "vitest";
import { droppedByLimits, failedSearch } from "../find-scenes";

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
