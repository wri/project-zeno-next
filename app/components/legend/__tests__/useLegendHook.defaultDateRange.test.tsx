// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLegendHook } from "../useLegendHook";
import { DATASET_IDS } from "@/app/constants/datasets";
import useMapStore from "@/app/store/mapStore";
import type { Layer } from "@/app/store/layerManagerSlice";

// See useLegendHook.contextLayer.test.tsx: one stable stub object.
vi.mock("@/app/hooks/useDatasetsCatalog", () => {
  const catalog = { palettesByDatasetId: {}, isLoading: false, error: null };
  return { useDatasetsCatalog: () => catalog };
});

const viirs: Layer = {
  id: "dataset-13",
  name: "VIIRS fire alerts",
  type: "raster",
  visible: true,
  tileUrl: "https://example.test/viirs/{z}/{x}/{y}.png",
  datasetId: DATASET_IDS.viirsFireAlerts,
};

function legendEntryBody(layer: Layer): ReactNode {
  useMapStore.setState({ layers: [layer] });
  const { result } = renderHook(() => useLegendHook());
  const entry = result.current.layers.find((l) => l.id === layer.id);
  return entry && "children" in entry ? entry.children : undefined;
}

function renderWithQueries(node: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ChakraProvider value={defaultSystem}>{node}</ChakraProvider>
    </QueryClientProvider>
  );
}

describe("a dataset whose tiles have a moving default date range", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { start_date: "2026-11-10", end_date: "2026-12-09" },
          status: "success",
        })
      )
    );
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the tiles' date range read from the tile service", async () => {
    renderWithQueries(legendEntryBody(viirs));

    expect(await screen.findByText("Nov 10 – Dec 9, 2026")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/default_date_range")
    );
  });

  it("shows a layer's own dates without asking the tile service", () => {
    renderWithQueries(
      legendEntryBody({
        ...viirs,
        startDate: "2026-10-01",
        endDate: "2026-10-31",
      })
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
