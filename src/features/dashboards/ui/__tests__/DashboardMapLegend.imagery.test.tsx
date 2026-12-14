// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import DashboardMapLegend from "../DashboardMapLegend";
import type { MapWidgetLayer } from "../../lib/mapWidgets";
import type { Scene, SceneSearchResult } from "@/src/features/imagery";
import { i18n } from "@/src/shared/lib/i18n";

const request = {
  aois: [{ source: "gadm", srcId: "PER.11.3_1" }],
  aoiNames: ["Paracas"],
  targetDate: "2026-06-15",
  windowDays: 7,
  maxCloudCover: 20,
  maxItems: 50,
  sort: "cloud" as const,
};

const sentinel2: MapWidgetLayer = {
  kind: "imagery",
  title: "Sentinel-2 imagery, 2026-06-15",
  tileUrl: "",
  sentinel2: request,
  imagery: {
    provider: "sentinel-2",
    mosaicId: "token",
    targetDate: "2026-06-15",
    windowDays: 7,
    maxCloudCover: 20,
    aoiNames: ["Paracas"],
  },
};

const scene: Scene = {
  id: "s",
  bbox: [0, 0, 1, 1],
  datetime: "2026-06-14T15:00:00Z",
  cloudCover: 4,
  nodata: 0,
  gridCode: "MGRS-18LTM",
  visualHref: "https://cogs/TCI.tif",
  rank: 0,
};

const found = (scenes: Scene[], count = scenes.length): SceneSearchResult => ({
  status: scenes.length ? "ok" : "no_scenes",
  scenes,
  found: count,
  summary: scenes.length
    ? {
        itemCount: scenes.length,
        startDate: "2026-06-14",
        endDate: "2026-06-14",
        meanCloudCover: 4,
      }
    : { itemCount: 0 },
});

function renderLegend(
  layer: MapWidgetLayer,
  imageryScenes?: SceneSearchResult,
  print = false
) {
  return render(
    <ChakraProvider value={defaultSystem}>
      <DashboardMapLegend
        layer={layer}
        opacity={{ main: 100, context: 100 }}
        onOpacityChange={() => {}}
        imageryScenes={imageryScenes}
        print={print}
      />
    </ChakraProvider>
  );
}

describe("DashboardMapLegend for imagery", () => {
  it("shows the explorer's imagery chips, with no window or scene count", () => {
    renderLegend(sentinel2, found([scene], 40));
    for (const label of ["DATES", "CLOUD", "AREA", "ON TOP"]) {
      expect(screen.getByText(label)).toBeDefined();
    }
    expect(screen.queryByText("WINDOW")).toBeNull();
    expect(screen.queryByText("SCENES")).toBeNull();
  });

  it("offers no edit", () => {
    renderLegend(sentinel2, found([scene]));
    expect(screen.queryByRole("button", { name: /edit/i })).toBeNull();
  });

  it("shows the search state, then the note when no scene matched", () => {
    const { unmount } = renderLegend(sentinel2);
    expect(screen.getByText("Searching scenes…")).toBeDefined();
    unmount();
    renderLegend(sentinel2, found([]));
    expect(screen.getByText(/No Sentinel-2 scenes match/)).toBeDefined();
  });

  it("prints the parameters without buttons", () => {
    renderLegend(sentinel2, found([scene]), true);
    expect(screen.getByText("ON TOP")).toBeDefined();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("shows Planet imagery's month without a ranking", () => {
    renderLegend({
      kind: "imagery",
      title: "Planet imagery",
      tileUrl: "https://tiles.planet.com/{z}/{x}/{y}.png",
      imagery: {
        provider: "planet",
        mosaicId: "planet_2026_06",
        startDate: "2026-06-01",
        endDate: "2026-06-30",
        aoiNames: ["Paracas"],
      },
    });
    expect(screen.getByText("DATES")).toBeDefined();
    expect(screen.queryByText("ON TOP")).toBeNull();
  });
});

describe("DashboardMapLegend for imagery in Spanish", () => {
  it("names the info button and its popover in Spanish, with Spanish chips", async () => {
    await act(() => i18n.changeLanguage("es"));
    try {
      renderLegend(sentinel2, found([scene], 40));

      const info = screen.getByRole("button", {
        name: "Acerca de Satellite Imagery",
      });
      for (const label of ["FECHAS", "NUBES", "ÁREA", "PRIORIDAD"]) {
        expect(screen.getByText(label)).toBeDefined();
      }

      await act(async () => {
        fireEvent.click(info);
      });
      expect(await screen.findByText("Información de la capa")).toBeDefined();
      expect(screen.queryByText("Layer information")).toBeNull();
    } finally {
      await act(() => i18n.changeLanguage("en"));
    }
  });
});
