// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLegendHook } from "../useLegendHook";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import type { Layer } from "@/app/store/layerManagerSlice";
import { toaster } from "@/src/shared/ui/toaster";
import { IMAGERY_LEGEND_GROUP_ID, toLayerImagery } from "@/app/utils/imagery";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

// A stable stub: useLegendHook depends on `palettesByDatasetId` in an effect.
vi.mock("@/src/entities/dataset/api/use-datasets-catalog", () => {
  const catalog = { palettesByDatasetId: {}, isLoading: false, error: null };
  return { useDatasetsCatalog: () => catalog };
});

// The legend reads tile services' default date ranges through React Query.
function withQueryClient({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}

const capture = (id: string, visible: boolean): Layer => ({
  id,
  name: "Satellite Imagery",
  type: "raster",
  visible,
  opacity: 0.6,
  tileUrl: "https://tiles.example.com/{z}/{x}/{y}.png",
  imagery: toLayerImagery({ provider: "planet", mosaic_id: id }),
});

const area: Layer = {
  id: "Pará, Brazil",
  name: "Pará, Brazil",
  type: "geojson",
  visible: true,
};

const removeAll = () => {
  const { result } = renderHook(() => useLegendHook(), {
    wrapper: withQueryClient,
  });
  act(() =>
    result.current.handleLayerAction({
      action: "remove",
      payload: { id: IMAGERY_LEGEND_GROUP_ID },
    })
  );
};

const undo = () => {
  const [{ action }] = vi.mocked(toaster.create).mock.calls[0];
  act(() => action!.onClick());
};

describe("useLegendHook Remove all imagery", () => {
  beforeEach(() => {
    vi.mocked(toaster.create).mockClear();
    useChatStore.setState({ currentThreadId: "thread-1" });
    useMapStore.setState({
      layers: [
        area,
        capture("imagery-planet-new", false),
        capture("imagery-planet-old", true),
      ],
    });
  });

  it("removes every capture and offers Undo in a toast", () => {
    removeAll();

    expect(useMapStore.getState().layers).toEqual([area]);
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Imagery removed",
        type: "success",
        action: expect.objectContaining({ label: "Undo" }),
      })
    );
  });

  it("Undo brings every capture back as it was", () => {
    const before = useMapStore.getState().layers;
    removeAll();

    undo();

    expect(useMapStore.getState().layers).toEqual(before);
  });

  it("Undo does nothing once the conversation has changed", () => {
    removeAll();
    useChatStore.setState({ currentThreadId: "thread-2" });
    useMapStore.setState({ layers: [] });

    undo();

    expect(useMapStore.getState().layers).toEqual([]);
  });

  it("shows no toast when there was no capture to remove", () => {
    useMapStore.setState({ layers: [area] });

    removeAll();

    expect(toaster.create).not.toHaveBeenCalled();
  });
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
    const { result } = renderHook(() => useLegendHook(), {
      wrapper: withQueryClient,
    });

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
