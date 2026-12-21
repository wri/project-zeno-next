import { describe, expect, it } from "vitest";

import useMapStore from "@/app/store/mapStore";
import { useSelectionStore } from "@/src/features/analysis";

describe("mapStore reset", () => {
  it("clears the analysis selection so a new thread offers no old nudge", () => {
    useSelectionStore.setState({
      selection: { name: "Brazil", source: "gadm", srcId: "BRA" },
    });

    useMapStore.getState().reset();

    expect(useSelectionStore.getState().selection).toBeNull();
  });
});
