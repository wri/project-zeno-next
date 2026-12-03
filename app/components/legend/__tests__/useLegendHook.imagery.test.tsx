// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLegendHook } from "../useLegendHook";
import useMapStore from "@/app/store/mapStore";
import type { Layer } from "@/app/store/layerManagerSlice";
import { toLayerImagery } from "@/app/utils/imagery";

// Stable stub: useLegendHook depends on `palettesByDatasetId` in an effect.
vi.mock("@/app/hooks/useDatasetsCatalog", () => {
  const catalog = { palettesByDatasetId: {}, isLoading: false, error: null };
  return { useDatasetsCatalog: () => catalog };
});

const planetMarch: Layer = {
  id: "imagery-planet:2026-03",
  name: "Satellite Imagery (Mar 1, 2026)",
  type: "raster",
  visible: true,
  tileUrl:
    "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/{z}/{x}/{y}.png?month=2026-03",
  minzoom: 10,
  maxzoom: 15,
  bounds: [-70, -4.5, -69.5, -4],
  attribution: "Imagery © Planet Labs PBC",
  imagery: toLayerImagery({
    provider: "planet",
    mosaic_id: "planet:2026-03",
    start_date: "2026-03-01",
    end_date: "2026-03-31",
    target_date: "2026-03-01",
    aoi_names: ["Tabatinga, Amazonas, Brazil"],
  }),
};

describe("useLegendHook imagery actions", () => {
  beforeEach(() => {
    useMapStore.setState({ layers: [planetMarch] });
  });

  it("shows the month the Planet Edit asks for as the live capture", () => {
    const { result } = renderHook(() => useLegendHook());

    act(() =>
      result.current.handleLayerAction({
        action: "imagery-planet-month",
        payload: { id: planetMarch.id, month: "2025-11" },
      })
    );

    expect(useMapStore.getState().layers.map((l) => [l.id, l.visible])).toEqual(
      [
        ["imagery-planet:2025-11", true],
        ["imagery-planet:2026-03", false],
      ]
    );
  });
});
