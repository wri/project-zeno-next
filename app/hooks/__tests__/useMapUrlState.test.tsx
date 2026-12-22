// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn((href: string) => {
  window.history.replaceState(null, "", href);
});

vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => routerStub,
  useSearchParams: () => searchStub,
}));
const routerStub = { replace, push: vi.fn() };
const searchStub = new URLSearchParams();

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { toaster } from "@/src/shared/ui/toaster";
import {
  mapUrlStateFromStores,
  resetMapUrlSession,
  useMapUrlState,
} from "@/app/hooks/useMapUrlState";
import useMapStore from "@/app/store/mapStore";
import { areaSelectionLayer } from "@/app/store/chat-tools/pickAoi";
import useChatStore from "@/app/store/chatStore";
import type { ResolvedLayer } from "@/app/utils/layerRefs";

const TCL: ResolvedLayer = {
  key: "tcl",
  resolved: true,
  name: "Tree cover loss",
  dataset_id: 4,
  params: { years: [2018, 2022], canopy: 30 },
  defaults: { years: [2001, 2025], canopy: 30 },
  start_date: "2018-01-01",
  end_date: "2022-12-31",
  layers: [{ name: "Tree cover loss", tile_url: "https://t/tcl.png" }],
  context_layer: null,
  canopy_overlay: null,
};

const GEOMETRY = {
  type: "FeatureCollection",
  features: [],
};

function respond(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 404, statusText: "", json: async () => body };
}

function mockApi() {
  vi.mocked(apiFetch).mockImplementation(async (path: string) => {
    if (path === "/api/layers/resolve") {
      return respond({
        layers: [
          TCL,
          {
            key: "gone",
            resolved: false,
            reason: "unknown_key",
            detail: "no layer has the key 'gone'",
          },
        ],
      }) as Response;
    }
    if (path === "/api/geometry/gadm/BRA.14_1") {
      return respond({
        name: "Pará",
        source: "gadm",
        src_id: "BRA.14_1",
        subtype: "state-province",
        geometry: GEOMETRY,
      }) as Response;
    }
    return respond({}, false) as Response;
  });
}

beforeEach(() => {
  vi.useRealTimers();
  resetMapUrlSession();
  replace.mockClear();
  vi.mocked(apiFetch).mockReset();
  vi.mocked(toaster.create).mockClear();
  useMapStore.setState({ layers: [], geoJsonRegistry: [], viewport: null });
  useChatStore.setState({ dateRange: null });
  window.history.replaceState(null, "", "/app");
});

describe("useMapUrlState", () => {
  it("restores the map from the link, then writes it back", async () => {
    mockApi();
    window.history.replaceState(
      null,
      "",
      "/app?ff=dashboards&layers=tcl;years=2018-2022;canopy=30;hidden,gone" +
        "&areas=gadm:BRA.14_1&dates=2020-01-01..2020-12-31&view=-3.4,-52.1,5.2&v=1"
    );

    renderHook(() => useMapUrlState(true, 4));

    // The view and dates are in the stores before the map mounts.
    expect(useMapStore.getState().viewport).toEqual({
      latitude: -3.4,
      longitude: -52.1,
      zoom: 5.2,
    });
    expect(useChatStore.getState().dateRange?.start.getFullYear()).toBe(2020);

    await waitFor(() =>
      expect(useMapStore.getState().layers.map((l) => l.id)).toEqual([
        "dataset-4",
        "Pará",
      ])
    );
    const [tcl, area] = useMapStore.getState().layers;
    expect(tcl.visible).toBe(false);
    expect(tcl.tileUrl).toBe("https://t/tcl.png");
    expect(area.aoiSelection?.aois[0].src_id).toBe("BRA.14_1");
    // The same layer the agent's pick_aoi adds for that selection.
    expect(area.selectionName).toBe("Pará");
    expect(area).toMatchObject({
      ...areaSelectionLayer(area.aoiSelection!),
      visible: true,
    });
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Not shown: gone" })
    );

    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(window.location.search).toBe(
      "?ff=dashboards&layers=tcl;years=2018-2022;canopy=30;hidden" +
        "&areas=gadm:BRA.14_1&dates=2020-01-01..2020-12-31&view=-3.4,-52.1,5.2&v=1"
    );
  });

  it("adds the default layer when the resolver fails", async () => {
    vi.mocked(apiFetch).mockResolvedValue(respond({}, false) as Response);
    window.history.replaceState(null, "", "/app?layers=tcl&v=1");

    renderHook(() => useMapUrlState(true, 4));

    await waitFor(() =>
      expect(useMapStore.getState().layers.map((l) => l.datasetId)).toEqual([4])
    );
  });

  it("adds the default layer when the resolver fails after an area has landed", async () => {
    mockApi();
    const respondWithArea = vi.mocked(apiFetch).getMockImplementation()!;
    let failResolver = () => {};
    vi.mocked(apiFetch).mockImplementation((path, init) =>
      path === "/api/layers/resolve"
        ? new Promise((_, reject) => {
            failResolver = () => reject(new Error("offline"));
          })
        : respondWithArea(path, init)
    );
    window.history.replaceState(
      null,
      "",
      "/app?layers=tcl&areas=gadm:BRA.14_1&v=1"
    );

    renderHook(() => useMapUrlState(true, 4));
    const layerIds = () => useMapStore.getState().layers.map((l) => l.id);
    await waitFor(() => expect(layerIds()).toEqual(["Pará"]));
    failResolver();

    await waitFor(() =>
      expect([...layerIds()].sort()).toEqual(["Pará", "dataset-4"])
    );
  });

  it("waits for sign-in before it restores", async () => {
    mockApi();
    window.history.replaceState(null, "", "/app?layers=tcl&v=1");

    const { rerender } = renderHook(({ ready }) => useMapUrlState(ready, 4), {
      initialProps: { ready: false },
    });
    await act(async () => {});
    expect(apiFetch).not.toHaveBeenCalled();

    rerender({ ready: true });
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
  });

  it("does not read the URL again after the first mount", async () => {
    // An empty map writes `layers=`: the user removed every dataset layer.
    window.history.replaceState(null, "", "/app?layers=&v=1");
    const first = renderHook(() => useMapUrlState(true, 4));
    first.unmount();
    useMapStore.setState({ viewport: { latitude: 1, longitude: 2, zoom: 3 } });
    window.history.replaceState(null, "", "/app?view=10,20,4&v=1");

    renderHook(() => useMapUrlState(true, 4));

    expect(useMapStore.getState().viewport).toEqual({
      latitude: 1,
      longitude: 2,
      zoom: 3,
    });
    await waitFor(() =>
      expect(window.location.search).toBe("?layers=&view=1,2,3&v=1")
    );
  });
});

describe("mapUrlStateFromStores", () => {
  it("lists URL layers in draw order and areas newest first", () => {
    useMapStore.setState({
      layers: [
        {
          id: "dataset-4",
          name: "Tree cover loss",
          type: "raster",
          visible: true,
          datasetId: 4,
          layerRef: { key: "tcl", params: { canopy: 30 } },
        },
        {
          id: "dataset-4-ctx-primary_forest",
          name: "primary_forest",
          type: "raster",
          visible: true,
          datasetId: 4,
          parentLayerId: "dataset-4",
        },
        { id: "imagery", name: "Imagery", type: "raster", visible: true },
        {
          id: "Pará",
          name: "Pará",
          type: "geojson",
          visible: true,
          featureRefs: [{ name: "Pará", source: "GADM", srcId: "BRA.14_1" }],
        },
        {
          id: "c1",
          name: "Mine",
          type: "geojson",
          visible: true,
          featureRefs: [{ name: "Mine", source: "custom", srcId: "c1" }],
        },
      ],
      viewport: null,
    });

    expect(mapUrlStateFromStores()).toEqual({
      layers: [{ key: "tcl", params: { canopy: 30 } }],
      areas: [
        [{ source: "custom", srcId: "c1" }],
        [{ source: "GADM", srcId: "BRA.14_1" }],
      ],
      dates: undefined,
      view: undefined,
    });
  });
});

describe("the default layer", () => {
  const datasetIds = () =>
    useMapStore.getState().layers.map((l) => l.datasetId);

  it("is added once when the link has no layers parameter", async () => {
    renderHook(() => useMapUrlState(true, 4));
    await waitFor(() => expect(datasetIds()).toEqual([4]));

    // A later mount in the same document does not add it again.
    useMapStore.setState({ layers: [] });
    renderHook(() => useMapUrlState(true, 4));
    await act(async () => {});
    expect(datasetIds()).toEqual([]);
  });

  it("waits for sign-in", async () => {
    const { rerender } = renderHook(({ ready }) => useMapUrlState(ready, 4), {
      initialProps: { ready: false },
    });
    await act(async () => {});
    expect(datasetIds()).toEqual([]);

    rerender({ ready: true });
    await waitFor(() => expect(datasetIds()).toEqual([4]));
  });

  it("is not added under an empty layers parameter", async () => {
    window.history.replaceState(null, "", "/app?layers=&v=1");

    renderHook(() => useMapUrlState(true, 4));
    await act(async () => {});

    expect(datasetIds()).toEqual([]);
  });

  it("goes under the areas of a link that has areas but no layers", async () => {
    mockApi();
    window.history.replaceState(null, "", "/app?areas=gadm:BRA.14_1&v=1");

    renderHook(() => useMapUrlState(true, 4));

    await waitFor(() =>
      expect(useMapStore.getState().layers.map((l) => l.id)).toEqual([
        "dataset-4",
        "Pará",
      ])
    );
  });
});
