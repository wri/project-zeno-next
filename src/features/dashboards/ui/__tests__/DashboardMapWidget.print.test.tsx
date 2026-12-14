// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useImperativeHandle } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in MapLibre map: the widget only asks it to repaint and to report
// its next idle.
const maplibre = vi.hoisted(() => {
  const idle: (() => void)[] = [];
  const map = {
    once: vi.fn((event: string, cb: () => void) => {
      if (event === "idle") idle.push(cb);
    }),
    on: vi.fn<(event: string, cb: () => void) => void>(),
    off: vi.fn(),
    triggerRepaint: vi.fn(),
    getZoom: () => maplibre.zoom,
  };
  const maplibre = {
    idle,
    // What the map reports as its zoom.
    zoom: 1,
    // The props the last rendered map was created with.
    props: {} as { interactive?: boolean },
    map,
    // Stable across renders, as the real useMap() ref is.
    mapRef: { getMap: () => map },
  };
  return maplibre;
});

// Real MapLibre needs WebGL (unavailable in happy-dom): stub react-map-gl with
// a map that loads on mount.
vi.mock("react-map-gl/maplibre", () => {
  const Passthrough = ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  );
  const MapGl = ({
    children,
    onLoad,
    ref,
    interactive,
  }: {
    children?: React.ReactNode;
    onLoad?: () => void;
    ref?: React.Ref<unknown>;
    interactive?: boolean;
  }) => {
    maplibre.props = { interactive };
    useImperativeHandle(ref, () => ({
      getMap: () => maplibre.map,
      fitBounds: vi.fn(),
    }));
    useEffect(() => onLoad?.(), []); // eslint-disable-line react-hooks/exhaustive-deps
    return <div data-testid="maplibre">{children}</div>;
  };
  return {
    __esModule: true,
    default: MapGl,
    AttributionControl: Passthrough,
    Layer: Passthrough,
    Marker: Passthrough,
    NavigationControl: Passthrough,
    Source: Passthrough,
    useMap: () => ({ current: maplibre.mapRef }),
  };
});

// The area geometry never arrives unless a test says otherwise.
vi.mock("@/app/utils/geometryClient", () => ({
  fetchGeometry: vi.fn(() => new Promise(() => {})),
}));

// The Sentinel-2 scene search: undefined (still running) unless a test sets
// its result. deck.gl needs WebGL, so its layers draw nothing.
const sentinel2 = vi.hoisted(() => ({
  result: undefined as SceneSearchResult | undefined,
}));
vi.mock("@/src/features/imagery", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/features/imagery")>()),
  useSentinel2Scenes: () => sentinel2.result,
  Sentinel2Layers: () => null,
}));

import { DATASET_IDS } from "@/app/constants/datasets";
import {
  DEFAULT_MAX_CLOUD_COVER,
  DEFAULT_MAX_ITEMS,
  DEFAULT_SORT,
  DEFAULT_WINDOW_DAYS,
  encodeRecipe,
  failedSearch,
  type Scene,
  type SceneSearchResult,
} from "@/src/features/imagery";
import { mapWidgetLayer, type MapWidgetLayer } from "../../lib/mapWidgets";
import DashboardMapWidget, { PRINT_READY_ATTR } from "../DashboardMapWidget";

const layer: MapWidgetLayer = {
  kind: "dataset",
  title: "Tree cover loss",
  tileUrl: "https://example.test/{z}/{x}/{y}.png",
};

const renderMap = (props: {
  print?: boolean;
  aoi?: { source: string; src_id: string; name: string };
  layer?: MapWidgetLayer;
}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChakraProvider value={defaultSystem}>
        <DashboardMapWidget
          layer={props.layer ?? layer}
          aoi={props.aoi}
          print={props.print}
        />
      </ChakraProvider>
    </QueryClientProvider>
  );

const readiness = (container: HTMLElement) =>
  container
    .querySelector(`[${PRINT_READY_ATTR}]`)
    ?.getAttribute(PRINT_READY_ATTR);

beforeEach(() => {
  maplibre.idle.length = 0;
  maplibre.zoom = 1;
  sentinel2.result = undefined;
  vi.clearAllMocks();
});

describe("DashboardMapWidget print readiness", () => {
  it("is drawn once the loaded map goes idle", () => {
    const { container } = renderMap({ print: true });

    expect(readiness(container)).toBe("false");
    // An already idle map is asked to repaint, so an idle event does come.
    expect(maplibre.map.triggerRepaint).toHaveBeenCalled();
    act(() => maplibre.idle.forEach((cb) => cb()));
    expect(readiness(container)).toBe("true");
  });

  it("waits for the area before it counts an idle map as drawn", () => {
    const { container } = renderMap({
      print: true,
      aoi: { source: "gadm", src_id: "GBR.1_1", name: "England" },
    });

    // Idle at the world view, before the area is known, would print the
    // wrong map.
    expect(maplibre.map.once).not.toHaveBeenCalled();
    expect(readiness(container)).toBe("false");
  });

  it("draws report maps static, so no pan can load tiles after they are ready", () => {
    renderMap({ print: true });
    expect(maplibre.props.interactive).toBe(false);
  });

  it("leaves dashboard maps unmarked", () => {
    const { container } = renderMap({});

    expect(readiness(container)).toBeUndefined();
    expect(maplibre.map.once).not.toHaveBeenCalled();
    expect(maplibre.props.interactive).toBe(true);
  });
});

describe("DashboardMapWidget legend", () => {
  // Real dataset cards: integrated alerts (3 classes), land cover (9).
  const alertsLayer = { ...layer, datasetId: 11 };
  const landCoverLayer = { ...layer, datasetId: 1 };
  const alertsNote = /^Near-real-time integrated disturbance alerts/;

  it("puts the legend under the map, not over it", () => {
    renderMap({ layer: alertsLayer });

    const item = screen.getByText("Low confidence");
    expect(screen.getByTestId("maplibre").contains(item)).toBe(false);
  });

  it("starts collapsed to one line, and opens on request", () => {
    renderMap({ layer: alertsLayer });

    expect(screen.queryByText(alertsNote)).toBeNull();
    const expand = screen.getByRole("button", { name: "Show full legend" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(expand);
    expect(screen.getByText(alertsNote)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(screen.queryByText(alertsNote)).toBeNull();
  });

  it("shows three classes collapsed, and the rest on request", () => {
    renderMap({ layer: landCoverLayer });

    expect(screen.getByText("Short vegetation")).toBeTruthy();
    expect(screen.queryByText("Water")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+6 more" }));
    expect(screen.getByText("Water")).toBeTruthy();
  });

  it("prints the legend open, with every class and the note, and no buttons", () => {
    renderMap({ print: true, layer: landCoverLayer });

    expect(screen.getByText("Built-up")).toBeTruthy();
    expect(screen.getByText(/^Single-year global land cover/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show less" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Layer opacity" })).toBeNull();
  });

  it("names the context layer the data sits within", () => {
    renderMap({
      layer: {
        ...layer,
        datasetId: DATASET_IDS.treeCoverLoss,
        context: {
          tileUrl: "https://example.test/pf/{z}/{x}/{y}.png",
          name: "primary_forest",
        },
      },
    });

    expect(screen.getByText("within")).toBeTruthy();
    expect(screen.getByText("Primary Forests (2001)")).toBeTruthy();
  });
});

describe("DashboardMapWidget zoom warning", () => {
  const imageryLayer: MapWidgetLayer = {
    kind: "imagery",
    title: "Imagery",
    tileUrl: "https://example.test/mosaic/{z}/{x}/{y}.png",
    minZoom: 8,
  };
  const warning = () => screen.queryByText(/Zoom in to see the satellite/);

  const zoomTo = (zoom: number) =>
    act(() => {
      maplibre.zoom = zoom;
      maplibre.map.on.mock.calls.forEach(([event, cb]) => {
        if (event === "zoomend") cb();
      });
    });

  it("warns below the imagery's min zoom, until the map zooms in", () => {
    renderMap({ layer: imageryLayer });
    expect(warning()).toBeTruthy();

    zoomTo(8);
    expect(warning()).toBeNull();

    zoomTo(5);
    expect(warning()).toBeTruthy();
  });

  it("stays away for a layer with no min zoom", () => {
    renderMap({ layer: { ...imageryLayer, minZoom: undefined } });
    expect(warning()).toBeNull();
  });

  it("stays out of the export", () => {
    renderMap({ layer: imageryLayer, print: true });
    expect(warning()).toBeNull();
  });
});

describe("DashboardMapWidget over Sentinel-2 imagery", () => {
  const sentinel2Layer = mapWidgetLayer({
    imagery: {
      provider: "sentinel-2",
      mosaic_id: encodeRecipe({
        aois: [{ source: "gadm", srcId: "BRA" }],
        aoiNames: ["Brazil"],
        targetDate: "2026-06-15",
        windowDays: DEFAULT_WINDOW_DAYS,
        maxCloudCover: DEFAULT_MAX_CLOUD_COVER,
        maxItems: DEFAULT_MAX_ITEMS,
        sort: DEFAULT_SORT,
      }),
    },
  })!;
  const scene: Scene = {
    id: "S2B_22MGA_20260614_0_L2A",
    bbox: [-49.6, -4.6, -48.6, -3.6],
    datetime: "2026-06-14T13:21:00Z",
    cloudCover: 3,
    nodata: 0,
    gridCode: "MGRS-22MGA",
    visualHref: "https://example.test/22MGA/TCI.tif",
    rank: 0,
  };
  const found: SceneSearchResult = {
    status: "ok",
    scenes: [scene],
    summary: { itemCount: 1 },
    found: 1,
  };
  const noImagery = () => screen.queryByText(/^No imagery/);
  const zoomWarning = () => screen.queryByText(/Zoom in to see the satellite/);

  it("draws at every zoom, so never asks to zoom in", () => {
    sentinel2.result = found;
    renderMap({ layer: sentinel2Layer });
    expect(zoomWarning()).toBeNull();
    expect(noImagery()).toBeNull();
  });

  it("says on the map when the area is too large for imagery", () => {
    sentinel2.result = failedSearch("too_large");
    renderMap({ layer: sentinel2Layer });
    expect(screen.getByText("No imagery: this area is too large")).toBeTruthy();
    expect(zoomWarning()).toBeNull();
  });

  it("says why when no scene matches or the search failed", () => {
    sentinel2.result = { ...found, status: "no_scenes", scenes: [], found: 0 };
    const { unmount } = renderMap({ layer: sentinel2Layer });
    expect(screen.getByText(/no scenes match/)).toBeTruthy();
    unmount();

    sentinel2.result = failedSearch("error");
    renderMap({ layer: sentinel2Layer });
    expect(screen.getByText(/the scene search failed/)).toBeTruthy();
  });

  it("says nothing on the map while the search runs", () => {
    renderMap({ layer: sentinel2Layer });
    expect(noImagery()).toBeNull();
  });

  it("keeps the reason in the export", () => {
    sentinel2.result = failedSearch("too_large");
    renderMap({ layer: sentinel2Layer, print: true });
    expect(noImagery()).toBeTruthy();
  });
});
