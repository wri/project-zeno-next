// @vitest-environment happy-dom
import { renderHook, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

const push = vi.fn();
vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push }),
}));

const runDirectAnalysis = vi.fn();
let analysisStatus: "idle" | "running" | "done" | "error" = "idle";
vi.mock("@/src/features/analysis", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAnalysis: () => ({ run: runDirectAnalysis, status: analysisStatus }),
}));

const saveAoiAsync = vi.fn().mockResolvedValue({});
let userAois: { source: string; src_id: string }[] = [];
vi.mock("@/src/entities/user-aoi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSaveUserAoi: () => ({ saveUserAoiAsync: saveAoiAsync, isSaving: false }),
  useUserAois: () => ({ data: userAois }),
}));

const createDashboardForArea = vi.fn();
let dashboardHookState: {
  existing: { id: string } | null;
  isResolving: boolean;
  isCreating: boolean;
  create: () => void;
};
let lastDashboardInput: unknown;
vi.mock("@/src/features/dashboards", () => ({
  useCreateDashboardForArea: (input: unknown) => {
    lastDashboardInput = input;
    return dashboardHookState;
  },
}));

import { toaster } from "@/src/shared/ui/toaster";
import { DATASET_CARDS } from "@/app/constants/datasets";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import { useSelectionStore } from "@/src/features/analysis";
import type { Layer } from "@/app/store/layerManagerSlice";
import { useAoiActions } from "../useAoiActions";

const selection = {
  name: "Paraná, Brazil",
  source: "gadm",
  srcId: "BRA.16_1",
  subtype: "state-province",
};

const datasetLayer: Layer = {
  id: "dataset-4",
  name: "Tree cover loss",
  type: "raster",
  visible: true,
  datasetId: 4,
};

const polygon = {
  type: "Polygon" as const,
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};

const target = {
  layerId: "Paraná, Brazil",
  areaName: "Paraná, Brazil",
  source: "GADM",
  srcId: "BRA.16_1",
  subtype: "state-province",
};

const render = (override: Partial<typeof target> | null = {}) =>
  renderHook(() =>
    useAoiActions(override === null ? null : { ...target, ...override })
  );

describe("useAoiActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userAois = [];
    analysisStatus = "idle";
    dashboardHookState = {
      existing: null,
      isResolving: false,
      isCreating: false,
      create: createDashboardForArea,
    };
    useSelectionStore.setState({ selection });
    useMapStore.setState({
      layers: [datasetLayer],
      geoJsonRegistry: [],
    });
    useChatStore.getState().clearDateRange();
  });

  it("returns null without a target", () => {
    expect(render(null).result.current).toBeNull();
  });

  it("reports the area and its available actions", () => {
    const { result } = render();

    expect(result.current?.areaName).toBe("Paraná, Brazil");
    expect(result.current?.canViewAnalysis).toBe(true);
    expect(result.current?.canSaveArea).toBe(true);
    expect(result.current?.canUseDashboard).toBe(true);
    expect(result.current?.dashboardLabel).toBe("Create Dashboard");
  });

  it("offers no analysis when no dataset is active", () => {
    useMapStore.setState({ layers: [] });
    expect(render().result.current?.canViewAnalysis).toBe(false);
  });

  it("ignores a context sub-layer as the active dataset", () => {
    useMapStore.setState({
      layers: [{ ...datasetLayer, parentLayerId: "dataset-9" }],
    });
    expect(render().result.current?.canViewAnalysis).toBe(false);
  });

  it("cannot save an area the user already owns", () => {
    expect(render({ source: "custom" }).result.current?.canSaveArea).toBe(
      false
    );
  });

  it("cannot save an area already in the user's areas", () => {
    userAois = [{ source: "gadm", src_id: "BRA.16_1" }];
    expect(render().result.current?.canSaveArea).toBe(false);
  });

  it("cannot save an area without a src id", () => {
    expect(render({ srcId: undefined }).result.current?.canSaveArea).toBe(
      false
    );
  });

  it("hides the dashboard action when the area resolved no src id", () => {
    expect(render({ srcId: undefined }).result.current?.canUseDashboard).toBe(
      false
    );
  });

  it("hides the dashboard action while the list is still resolving", () => {
    dashboardHookState = { ...dashboardHookState, isResolving: true };
    expect(render().result.current?.canUseDashboard).toBe(false);
  });

  it("labels the dashboard action Open when one already exists", () => {
    dashboardHookState = { ...dashboardHookState, existing: { id: "dash-1" } };
    expect(render().result.current?.dashboardLabel).toBe("Open Dashboard");
  });

  it("navigates to an existing dashboard instead of creating one", () => {
    dashboardHookState = { ...dashboardHookState, existing: { id: "dash-1" } };
    const { result } = render();

    act(() => result.current!.openOrCreateDashboard());

    expect(push).toHaveBeenCalledWith("/dashboards/dash-1");
    expect(createDashboardForArea).not.toHaveBeenCalled();
  });

  it("creates a dashboard when none exists", () => {
    const { result } = render();

    act(() => result.current!.openOrCreateDashboard());

    expect(createDashboardForArea).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("runs the direct analysis for View Analysis", () => {
    const { result } = render();

    act(() => result.current!.viewAnalysis());

    expect(runDirectAnalysis).toHaveBeenCalledWith({
      area: {
        name: "Paraná, Brazil",
        // Lowercased: the target carries the map layer id ("GADM"), the
        // backend's canonical source is "gadm".
        source: "gadm",
        srcId: "BRA.16_1",
        subtype: "state-province",
      },
      dataset: { id: 4, name: "Tree cover loss" },
      startDate: "2001-01-01",
      endDate: "2025-12-31",
    });
  });

  it("analyses a dataset over its own declared coverage when no range is pinned", () => {
    // PZB-1355: LGMS covers 2016–2024, so the catalogue-wide 2001–2025 default
    // would label its chart "YEARS 2001–25".
    useMapStore.setState({
      layers: [
        {
          id: "dataset-12",
          name: "lgms",
          type: "raster",
          visible: true,
          datasetId: 12,
        },
      ],
    });
    const { result } = render();

    act(() => result.current!.viewAnalysis());

    expect(runDirectAnalysis).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset: { id: 12, name: "Land GHG Monitoring System (LGMS)" },
        startDate: "2016-01-01",
        endDate: "2024-12-31",
      })
    );
  });

  it("prefers a pinned range over the dataset's declared coverage", () => {
    useMapStore.setState({
      layers: [
        {
          id: "dataset-12",
          name: "lgms",
          type: "raster",
          visible: true,
          datasetId: 12,
        },
      ],
    });
    // Local-time dates, so date-fns `format` can't shift across a day boundary.
    useChatStore.getState().setDateRange({
      start: new Date(2018, 0, 1),
      end: new Date(2020, 11, 31),
    });
    const { result } = render();

    act(() => result.current!.viewAnalysis());

    expect(runDirectAnalysis).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: "2018-01-01",
        endDate: "2020-12-31",
      })
    );
  });

  it("addresses the dashboard by the canonical lowercase source", () => {
    render({ source: "WDPA" });
    expect(lastDashboardInput).toEqual(
      expect.objectContaining({ source: "wdpa" })
    );
  });

  it("withholds View Analysis where the dataset's analysis doesn't cover the source", () => {
    useMapStore.setState({
      layers: [
        {
          id: "dataset-5",
          name: "Tree cover gain",
          type: "raster",
          visible: true,
          datasetId: 5,
        },
      ],
    });
    const wdpa = render({ source: "WDPA", srcId: "33922" }).result;
    expect(wdpa.current!.canViewAnalysis).toBe(false);
    act(() => wdpa.current!.viewAnalysis());
    expect(runDirectAnalysis).not.toHaveBeenCalled();

    expect(render().result.current!.canViewAnalysis).toBe(true);
  });

  it("withholds View Analysis for a view-only dataset", () => {
    // Taken from the catalogue rather than hard-coded: an id can stop being
    // view-only (dataset 13 did when it became an LGMS supporting layer).
    const viewOnly = DATASET_CARDS.find((c) => c.viewOnly);
    expect(viewOnly).toBeDefined();
    const datasetId = viewOnly!.dataset_id;
    useMapStore.setState({
      layers: [
        {
          id: `dataset-${datasetId}`,
          name: "View-only layer",
          type: "raster",
          visible: true,
          datasetId,
        },
      ],
    });
    const { result } = render();
    expect(result.current!.canViewAnalysis).toBe(false);
    act(() => result.current!.viewAnalysis());
    expect(runDirectAnalysis).not.toHaveBeenCalled();
  });

  it("skips a view-only layer to offer View Analysis for the next dataset", () => {
    const viewOnly = DATASET_CARDS.find((c) => c.viewOnly)!;
    useMapStore.setState({
      layers: [
        {
          id: `dataset-${viewOnly.dataset_id}`,
          name: "View-only layer",
          type: "raster",
          visible: true,
          datasetId: viewOnly.dataset_id,
        },
        datasetLayer,
      ],
    });
    const { result } = render();
    expect(result.current!.canViewAnalysis).toBe(true);
    act(() => result.current!.viewAnalysis());
    expect(runDirectAnalysis).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset: { id: 4, name: expect.any(String) },
      })
    );
  });

  it("offers View Analysis for a protected area on a dataset that covers it", () => {
    const { result } = render({ source: "WDPA", srcId: "33922" });
    expect(result.current!.canViewAnalysis).toBe(true);
  });

  it("explains rather than runs View Analysis for an area without a backend id", () => {
    const { result } = render({ srcId: undefined });

    act(() => result.current!.viewAnalysis());

    expect(runDirectAnalysis).not.toHaveBeenCalled();
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
  });

  it("surfaces a failed direct analysis as an error toast", () => {
    const { rerender } = render();
    expect(toaster.create).not.toHaveBeenCalled();

    analysisStatus = "error";
    rerender();

    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Couldn't run this analysis",
        type: "error",
      })
    );
  });

  it("does not analyse without a dataset", () => {
    useMapStore.setState({ layers: [] });
    const { result } = render();

    act(() => result.current!.viewAnalysis());

    expect(runDirectAnalysis).not.toHaveBeenCalled();
  });

  it("saves the area by reference to its source area, not as geometry", async () => {
    const { result } = render();

    await act(() => result.current!.saveArea());

    expect(saveAoiAsync).toHaveBeenCalledWith({
      source: "gadm",
      src_id: "BRA.16_1",
    });
  });

  it("explains rather than saves an area without a backend id", async () => {
    const { result } = render({ srcId: undefined });

    await act(() => result.current!.saveArea());

    expect(saveAoiAsync).not.toHaveBeenCalled();
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
  });

  it("says so when the area was already saved", async () => {
    saveAoiAsync.mockRejectedValueOnce(
      Object.assign(new Error("Area is already in your areas"), {
        status: 409,
      })
    );
    const { result } = render();

    await act(() => result.current!.saveArea());

    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Already in your areas" })
    );
  });

  it("leaves another area's ephemeral selection alone when removed", () => {
    // The label renders per area layer, so removing one must not retract the
    // nudges standing for a different one.
    useSelectionStore.setState({
      selection: { ...selection, name: "Acre, Brazil" },
    });
    useMapStore.setState({
      layers: [
        {
          id: "Paraná, Brazil",
          name: "Paraná, Brazil",
          type: "geojson",
          visible: true,
        },
      ],
    });
    const { result } = render();

    act(() => result.current!.removeFromMap());

    const state = useMapStore.getState();
    expect(state.layers.some((l) => l.id === "Paraná, Brazil")).toBe(false);
    expect(useSelectionStore.getState().selection?.name).toBe("Acre, Brazil");
  });

  it("removes the area's layer and clears the selection", () => {
    useMapStore.setState({
      layers: [
        datasetLayer,
        {
          id: "Paraná, Brazil",
          name: "Paraná, Brazil",
          type: "geojson",
          visible: true,
          // As VectorAreasLayer builds it: the layer's ref is its entry's, so
          // removing the layer drops the entry.
          featureRefs: [
            { name: "Paraná, Brazil", source: "GADM", srcId: "BRA.16_1" },
          ],
        },
      ],
      geoJsonRegistry: [
        {
          // "GADM", the map layer id, is what VectorAreasLayer actually
          // registers; the selection carries the lowercased "gadm". Using the
          // production casing here is the point of this fixture.
          ref: { name: "Paraná, Brazil", source: "GADM", srcId: "BRA.16_1" },
          data: { type: "Feature", properties: {}, geometry: polygon },
          srcId: "BRA.16_1",
        },
      ],
    });
    const { result } = render();

    act(() => result.current!.removeFromMap());

    const state = useMapStore.getState();
    expect(useSelectionStore.getState().selection).toBeNull();
    expect(state.layers.some((l) => l.id === "Paraná, Brazil")).toBe(false);
    expect(state.geoJsonRegistry).toHaveLength(0);
    // The dataset layer is untouched — only the area is removed.
    expect(state.layers.map((l) => l.id)).toEqual(["dataset-4"]);
  });
});
