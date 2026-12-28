import { beforeEach, describe, expect, it } from "vitest";
import type { ImageryInfo } from "@/src/entities/map";
import { PLANET_METADATA } from "@/app/constants/planet-metadata";
import { buildImageryGroup, imageryZoomTarget } from "@/app/utils/imagery";
import { buildVisibleImagery } from "@/app/utils/viewContext";
import useMapStore from "../mapStore";
import { showImageryTool } from "../chat-tools/showImagery";
import { showPlanetMonth } from "../planetCaptures";

const BOUNDS: [number, number, number, number] = [-70, -4.5, -69.5, -4];

/** A show_planet_imagery payload, as PlanetImageryProvider.get_imagery builds it. */
function planetPayload(month: string, endDate: string): ImageryInfo {
  return {
    provider: "planet",
    tile_url: `https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/{z}/{x}/{y}.png?month=${month}`,
    bounds: BOUNDS,
    min_zoom: 10,
    max_zoom: 15,
    mosaic_id: `planet:${month}`,
    item_count: null,
    start_date: `${month}-01`,
    end_date: endDate,
    mean_cloud_cover: null,
    min_cloud_cover: null,
    max_cloud_cover_observed: null,
    target_date: `${month}-01`,
    window_days: null,
    max_cloud_cover: null,
    aoi_names: ["Tabatinga, Amazonas, Brazil"],
  };
}

const showAgentPlanet = (imagery: ImageryInfo) =>
  showImageryTool(
    {
      type: "tool",
      name: "show_planet_imagery",
      timestamp: "2026-12-03T10:00:00Z",
      imagery,
    },
    undefined,
    { applyToMap: true }
  );

const layers = () => useMapStore.getState().layers;
const layer = (id: string) => layers().find((l) => l.id === id);
const shown = () => layers().map((l) => [l.id, l.visible]);

describe("showPlanetMonth", () => {
  beforeEach(() => {
    useMapStore.setState({ layers: [] });
  });

  it("adds the month's capture on top, live, and keeps the old one", async () => {
    await showAgentPlanet(planetPayload("2026-03", "2026-03-31"));

    showPlanetMonth("imagery-planet:2026-03", "2025-06");

    expect(shown()).toEqual([
      ["imagery-planet:2025-06", true],
      ["imagery-planet:2026-03", false],
    ]);
  });

  it("makes the layer the agent makes for that area and month", async () => {
    await showAgentPlanet(planetPayload("2025-06", "2025-06-30"));
    const agentMade = layer("imagery-planet:2025-06");
    useMapStore.setState({ layers: [] });
    await showAgentPlanet(planetPayload("2026-03", "2026-03-31"));

    showPlanetMonth("imagery-planet:2026-03", "2025-06");

    expect(layer("imagery-planet:2025-06")).toEqual(agentMade);
  });

  it("reads as an agent-made Planet capture wherever a layer is read", async () => {
    await showAgentPlanet(planetPayload("2026-03", "2026-03-31"));

    showPlanetMonth("imagery-planet:2026-03", "2025-06");

    const group = buildImageryGroup(
      layers().filter((l) => !!l.imagery),
      false
    );
    // The thumbnail: one tile of the month's mosaic.
    expect(group?.thumbnailUrl).toMatch(/\/\d+\/\d+\/\d+\.png\?month=2025-06$/);
    // The info dialog and its image date (the citation's year).
    expect(group?.metadata).toBe(PLANET_METADATA);
    expect(group?.imageDate).toBe("2025-06-01");
    expect(group?.captures[0]).toMatchObject({
      dateLabel: "Jun 2025",
      metaLabel: "Planet",
      live: true,
    });
    expect(group?.planet).toEqual({
      layerId: "imagery-planet:2025-06",
      month: "2025-06",
    });
    // The zoom hint: Planet draws from zoom 10, over the area.
    expect(imageryZoomTarget(layers(), 6)).toEqual({
      zoom: 10,
      center: [-69.75, -4.25],
    });
    // The map's raster source and its attribution.
    expect(layer("imagery-planet:2025-06")).toMatchObject({
      tileUrl:
        "https://tiles.globalforestwatch.org/integrated_alerts_planet_imagery/{z}/{x}/{y}.png?month=2025-06",
      minzoom: 10,
      maxzoom: 15,
      bounds: BOUNDS,
      attribution: "Imagery © Planet Labs PBC",
    });
    // view_context: only the live capture, as for an agent-made one.
    expect(buildVisibleImagery(layers())).toEqual([
      {
        imagery_id: "planet:2025-06",
        provider: "planet",
        aoi_names: ["Tabatinga, Amazonas, Brazil"],
        target_date: "2025-06-01",
        start_date: "2025-06-01",
        end_date: "2025-06-30",
      },
    ]);
  });

  it("re-shows a month that is already a capture", async () => {
    await showAgentPlanet(planetPayload("2025-06", "2025-06-30"));
    await showAgentPlanet(planetPayload("2026-03", "2026-03-31"));
    useMapStore.getState().setLayerOpacity("imagery-planet:2025-06", 0.4);

    showPlanetMonth("imagery-planet:2026-03", "2025-06");

    expect(shown()).toEqual([
      ["imagery-planet:2025-06", true],
      ["imagery-planet:2026-03", false],
    ]);
    expect(layer("imagery-planet:2025-06")?.opacity).toBe(0.4);
  });

  it("throws when there is no Planet capture to edit", () => {
    expect(() => showPlanetMonth("imagery-planet:2026-03", "2025-06")).toThrow(
      /No Planet capture/
    );
  });
});
