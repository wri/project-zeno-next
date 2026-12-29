// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLegendHook } from "../useLegendHook";
import { DATASET_IDS } from "@/src/entities/dataset";
import useMapStore from "@/app/store/mapStore";
import type { Layer } from "@/app/store/layerManagerSlice";

// See useLegendHook.contextLayer.test.tsx: one stable stub object.
vi.mock("@/src/entities/dataset/api/use-datasets-catalog", () => {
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

const queryClient = new QueryClient();

function renderLegend(layer: Layer) {
  useMapStore.setState({ layers: [layer] });
  return renderHook(() => useLegendHook(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

function datesChip(result: { current: ReturnType<typeof useLegendHook> }) {
  const entry = result.current.layers.find((l) => l.id === viirs.id);
  const params = entry && "params" in entry ? entry.params : undefined;
  return params?.find((p) => p.label === "DATES")?.value;
}

async function settleQueries() {
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
}

const fetchMock = vi.fn();

describe("a dataset whose tiles have a moving default date range", () => {
  beforeEach(() => {
    queryClient.clear();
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
    const { result } = renderLegend(viirs);

    await waitFor(() => expect(datesChip(result)).toBe("Nov 10 – Dec 9, 2026"));
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/default_date_range")
    );
  });

  it("shows a layer's own dates without asking the tile service", () => {
    const { result } = renderLegend({
      ...viirs,
      startDate: "2026-10-01",
      endDate: "2026-10-31",
    });

    expect(datesChip(result)).toBe("Oct 1–31, 2026");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows no dates when the tile service fails", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 500 }));
    const { result } = renderLegend(viirs);

    await settleQueries();

    expect(datesChip(result)).toBeUndefined();
  });

  it("shows no dates when the tile service answers in another shape", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: { max_date: "2026-12-09" } }))
    );
    const { result } = renderLegend(viirs);

    await settleQueries();

    expect(datesChip(result)).toBeUndefined();
  });
});
