import { describe, it, expect } from "vitest";

import {
  buildImageryGroup,
  clientImageryRequest,
  imageryCardDescription,
  captureDateLabel,
  captureMetaLabel,
  imageryAttribution,
  imageryCitation,
  imageryCloudNote,
  imageryLayerId,
  imageryLayerTitle,
  imageryLegendInfo,
  imageryLegendParams,
  imagerySubtitle,
  imageryThumbnailUrl,
  imageryZoomTarget,
  isImageryLayerId,
  isImageryTool,
  sceneCountParam,
  toImageryMeta,
  toLayerImagery,
} from "@/app/utils/imagery";
import type { ImageryLegendMeta } from "@/app/utils/imagery";
import type { Layer } from "@/app/store/layerManagerSlice";
import {
  encodeRecipe,
  type CaptureStatus,
  type Sentinel2Request,
} from "@/src/features/imagery";
import { PLANET_METADATA } from "@/app/constants/planet-metadata";

describe("toImageryMeta", () => {
  it("resolves an explicit provider", () => {
    expect(toImageryMeta({ provider: "planet" }).provider).toBe("planet");
  });

  it("defaults a missing provider to sentinel-2", () => {
    expect(toImageryMeta({}).provider).toBe("sentinel-2");
  });

  it("treats an explicit null provider the same as a missing one", () => {
    expect(toImageryMeta({ provider: null }).provider).toBe("sentinel-2");
  });

  it("prefers start_date/end_date over the legacy date_start/date_end names", () => {
    const meta = toImageryMeta({
      start_date: "2026-06-12",
      end_date: "2026-06-16",
      date_start: "2020-01-01",
      date_end: "2020-01-02",
    });
    expect(meta.startDate).toBe("2026-06-12");
    expect(meta.endDate).toBe("2026-06-16");
  });

  it("falls back to the legacy date_start/date_end names on old payloads", () => {
    const meta = toImageryMeta({
      date_start: "2026-06-12",
      date_end: "2026-06-16",
    });
    expect(meta.startDate).toBe("2026-06-12");
    expect(meta.endDate).toBe("2026-06-16");
  });

  it("passes numeric, string and array fields through unchanged", () => {
    expect(
      toImageryMeta({
        item_count: 9,
        target_date: "2026-06-15",
        window_days: 30,
        max_cloud_cover: 50,
        mean_cloud_cover: 12.4,
        aoi_names: ["Paracas National Reserve"],
      })
    ).toEqual({
      provider: "sentinel-2",
      itemCount: 9,
      startDate: undefined,
      endDate: undefined,
      targetDate: "2026-06-15",
      windowDays: 30,
      maxCloudCover: 50,
      meanCloudCover: 12.4,
      aoiNames: ["Paracas National Reserve"],
    });
  });

  it("normalizes every explicit backend null to undefined, never the string 'null'", () => {
    const meta = toImageryMeta({
      item_count: null,
      target_date: null,
      window_days: null,
      max_cloud_cover: null,
      mean_cloud_cover: null,
    });
    expect(meta).toMatchObject({
      itemCount: undefined,
      targetDate: undefined,
      windowDays: undefined,
      maxCloudCover: undefined,
      meanCloudCover: undefined,
    });
  });

  it("defaults aoiNames to an empty array when absent", () => {
    expect(toImageryMeta({}).aoiNames).toEqual([]);
  });
});

const fullMeta = {
  item_count: 9,
  start_date: "2026-06-12",
  end_date: "2026-06-16",
  target_date: "2026-06-15",
  window_days: 30,
  max_cloud_cover: 50,
  aoi_names: ["Paracas National Reserve"],
};

// A Planet monthly-basemap payload as the backend actually serialises it
// (wri/project-zeno#800): fields the provider has no value for are explicit
// JSON nulls, not omitted.
const planetMeta: ImageryLegendMeta = {
  provider: "planet",
  item_count: null,
  start_date: "2026-07-01",
  end_date: "2026-07-31",
  mean_cloud_cover: null,
  min_cloud_cover: null,
  max_cloud_cover_observed: null,
  target_date: "2026-07-01",
  window_days: null,
  max_cloud_cover: null,
  aoi_names: ["Tabatinga, Amazonas, Brazil"],
};

describe("imageryLegendParams", () => {
  it("builds DATES, WINDOW, CLOUD and AREA chips from full metadata", () => {
    const params = imageryLegendParams(toImageryMeta(fullMeta));
    expect(params).toEqual([
      {
        label: "DATES",
        value: "Jun 12 – Jun 16, 2026",
        maxValueWidth: "26ch",
      },
      { label: "WINDOW", value: "±30 days" },
      { label: "CLOUD", value: "< 50%" },
      { label: "AREA", value: "Paracas National Reserve" },
    ]);
  });

  it("keeps the start year on a cross-year range", () => {
    const params = imageryLegendParams(
      toImageryMeta({ date_start: "2025-12-28", date_end: "2026-01-04" })
    );
    expect(params[0].value).toBe("Dec 28, 2025 – Jan 4, 2026");
  });

  it("joins multiple AOI names into one AREA chip", () => {
    const params = imageryLegendParams(
      toImageryMeta({ aoi_names: ["Peru", "Paracas"] })
    );
    expect(params).toEqual([{ label: "AREA", value: "Peru, Paracas" }]);
  });

  it("omits every chip whose metadata is missing", () => {
    expect(imageryLegendParams(toImageryMeta({}))).toEqual([]);
    expect(
      imageryLegendParams(toImageryMeta({ start_date: "2026-06-12" }))
    ).toEqual([]);
    expect(imageryLegendParams(toImageryMeta({ aoi_names: [] }))).toEqual([]);
  });

  it("treats a Planet monthly basemap's null stats as absent", () => {
    expect(imageryLegendParams(toImageryMeta(planetMeta))).toEqual([
      {
        label: "DATES",
        value: "Jul 1 – Jul 31, 2026",
        maxValueWidth: "26ch",
      },
      { label: "AREA", value: "Tabatinga, Amazonas, Brazil" },
    ]);
  });

  it.each([
    [20, "< 20%"],
    [100, "any"],
  ])("writes a %i% cloud limit as %s", (limit, value) => {
    expect(
      imageryLegendParams(toImageryMeta({ max_cloud_cover: limit }))
    ).toEqual([{ label: "CLOUD", value }]);
  });

  it("falls back to full dates when a bound is unparseable", () => {
    const params = imageryLegendParams(
      toImageryMeta({ start_date: "not-a-date", end_date: "2026-06-16" })
    );
    expect(params[0].value).toBe("not-a-date – Jun 16, 2026");
  });
});

describe("imageryLegendInfo", () => {
  it("mentions scene count, target date and attribution", () => {
    expect(imageryLegendInfo(toImageryMeta(fullMeta))).toBe(
      "Sentinel-2 true-color mosaic built from 9 scenes closest to Jun 15, 2026. Contains modified Copernicus Sentinel data."
    );
  });

  it("singularises one scene and skips missing parts", () => {
    expect(imageryLegendInfo(toImageryMeta({ item_count: 1 }))).toBe(
      "Sentinel-2 true-color mosaic built from 1 scene. Contains modified Copernicus Sentinel data."
    );
    expect(imageryLegendInfo(toImageryMeta({}))).toBe(
      "Sentinel-2 true-color mosaic. Contains modified Copernicus Sentinel data."
    );
  });

  it("includes observed mean cloud cover when present", () => {
    expect(
      imageryLegendInfo(toImageryMeta({ mean_cloud_cover: 12.4 }))
    ).toContain("Mean observed cloud cover 12%.");
  });

  it("describes and attributes Planet mosaics, skipping null stats", () => {
    expect(imageryLegendInfo(toImageryMeta(planetMeta))).toBe(
      "Planet monthly true-color mosaic closest to Jul 1, 2026. Imagery © Planet Labs PBC."
    );
  });
});

describe("provider display", () => {
  it("labels and attributes Sentinel-2 imagery", () => {
    expect(imagerySubtitle("sentinel-2")).toBe("Sentinel-2 · True color");
    expect(imageryAttribution("sentinel-2")).toBe(
      "Contains modified Copernicus Sentinel data"
    );
  });

  it("labels and attributes Planet imagery", () => {
    expect(imagerySubtitle("planet")).toBe("Planet · Monthly mosaic");
    expect(imageryAttribution("planet")).toBe("Imagery © Planet Labs PBC");
  });
});

describe("imageryCloudNote", () => {
  it.each([
    [80, "Cloud limit raised to 80%. The imagery may show clouds."],
    [100, "Cloud limit raised to 100%. The imagery may show clouds."],
  ])("names the raised limit (%i%) above the default", (limit, note) => {
    expect(imageryCloudNote(toImageryMeta({ max_cloud_cover: limit }))).toBe(
      note
    );
  });

  it("returns undefined at or below the default, or when unknown", () => {
    expect(
      imageryCloudNote(toImageryMeta({ max_cloud_cover: 50 }))
    ).toBeUndefined();
    expect(
      imageryCloudNote(toImageryMeta({ max_cloud_cover: 10 }))
    ).toBeUndefined();
    expect(imageryCloudNote(toImageryMeta({}))).toBeUndefined();
    expect(
      imageryCloudNote(toImageryMeta({ max_cloud_cover: null }))
    ).toBeUndefined();
  });
});

describe("captureDateLabel", () => {
  it.each([
    ["one day", "2026-11-19", "2026-11-19", "Nov 19, 2026"],
    ["one month", "2026-11-19", "2026-11-29", "Nov 19 – 29, 2026"],
    ["two months", "2026-11-28", "2026-12-03", "Nov 28 – Dec 3, 2026"],
    ["two years", "2025-12-28", "2026-01-04", "Dec 28, 2025 – Jan 4, 2026"],
  ])(
    "labels a Sentinel-2 capture by its image dates over %s",
    (_span, start, end, label) => {
      expect(
        captureDateLabel(
          toImageryMeta({ ...fullMeta, start_date: start, end_date: end })
        )
      ).toBe(label);
    }
  );

  it("falls back to the target date while searching or with no images", () => {
    expect(
      captureDateLabel(
        toImageryMeta({ target_date: "2026-12-03", max_cloud_cover: 20 })
      )
    ).toBe("Dec 3, 2026");
  });

  it("labels a Planet capture by its mosaic month", () => {
    expect(
      captureDateLabel(
        toImageryMeta({ ...planetMeta, target_date: "2026-07-20" })
      )
    ).toBe("Jul 2026");
  });

  it("labels the latest Planet mosaic, which has no target date", () => {
    expect(
      captureDateLabel(toImageryMeta({ ...planetMeta, target_date: null }))
    ).toBe("Jul 2026");
  });

  it("is empty when there is no date to show", () => {
    expect(captureDateLabel(toImageryMeta({}))).toBe("");
  });
});

describe("captureMetaLabel", () => {
  it("names the provider, then the cloud limit and scene count", () => {
    expect(captureMetaLabel(toImageryMeta(fullMeta))).toBe(
      "Sentinel-2 · cloud <50% · 9 scenes"
    );
    expect(captureMetaLabel(toImageryMeta({ item_count: 1 }))).toBe(
      "Sentinel-2 · 1 scene"
    );
    expect(captureMetaLabel(toImageryMeta({ max_cloud_cover: 20 }))).toBe(
      "Sentinel-2 · cloud <20%"
    );
    expect(captureMetaLabel(toImageryMeta({}))).toBe("Sentinel-2");
  });

  it("leaves out the search window", () => {
    expect(captureMetaLabel(toImageryMeta({ window_days: 15 }))).toBe(
      "Sentinel-2"
    );
  });

  it("says 'any' for a 100% cloud limit, which filters nothing", () => {
    expect(
      captureMetaLabel(toImageryMeta({ max_cloud_cover: 100, item_count: 8 }))
    ).toBe("Sentinel-2 · cloud any · 8 scenes");
  });

  it("names Planet and renders no 'null' for its explicit nulls", () => {
    expect(captureMetaLabel(toImageryMeta(planetMeta))).toBe("Planet");
  });
});

describe("titles and ids", () => {
  it("formats the layer title with the target date", () => {
    expect(imageryLayerTitle("2026-06-15")).toBe(
      "Satellite Imagery (Jun 15, 2026)"
    );
    expect(imageryLayerTitle()).toBe("Satellite Imagery");
    expect(imageryLayerTitle("garbage")).toBe("Satellite Imagery (garbage)");
  });

  it("builds and recognises imagery layer ids", () => {
    expect(imageryLayerId("abc123")).toBe("imagery-abc123");
    expect(isImageryLayerId("imagery-abc123")).toBe(true);
    expect(isImageryLayerId("dataset-4")).toBe(false);
  });
});

describe("isImageryTool", () => {
  it("recognises every imagery provider's tool", () => {
    expect(isImageryTool("show_imagery")).toBe(true);
    expect(isImageryTool("show_planet_imagery")).toBe(true);
  });

  it("rejects other tools and a missing name", () => {
    expect(isImageryTool("pick_dataset")).toBe(false);
    expect(isImageryTool(undefined)).toBe(false);
  });
});

describe("buildImageryGroup", () => {
  const imageryLayer = (
    id: string,
    overrides: Partial<Layer> = {},
    metaOverrides: Record<string, unknown> = {}
  ): Layer =>
    ({
      id,
      name: "Satellite Imagery",
      type: "raster",
      visible: true,
      opacity: 0.8,
      tileUrl: "https://tiles.example.com/{z}/{x}/{y}.png",
      bounds: [-1, -1, 1, 1],
      minzoom: 8,
      maxzoom: 14,
      imagery: toLayerImagery({
        ...fullMeta,
        mosaic_id: id,
        ...metaOverrides,
      }),
      ...overrides,
    }) as Layer;

  it("returns null when there are no captures and nothing updating", () => {
    expect(buildImageryGroup([], false)).toBeNull();
  });

  it("builds the group from the newest (first) capture", () => {
    const group = buildImageryGroup(
      [
        imageryLayer("imagery-new"),
        imageryLayer(
          "imagery-old",
          { visible: false },
          { target_date: "2026-05-15", aoi_names: ["Pacaya-Samiria"] }
        ),
      ],
      false
    );

    expect(group).toMatchObject({
      kind: "imagery",
      id: "imagery-group",
      title: "Satellite Imagery",
      subtitle: "Sentinel-2 · True color",
      opacity: 80,
      updating: false,
      areaCount: 2,
    });
    expect(group?.params.map((p) => p.label)).toEqual([
      "DATES",
      "WINDOW",
      "CLOUD",
      "AREA",
    ]);
    expect(group?.captures).toHaveLength(2);
    expect(group?.captures[0]).toMatchObject({
      layerId: "imagery-new",
      live: true,
      dateLabel: "Jun 12 – 16, 2026",
      metaLabel: "Sentinel-2 · cloud <50% · 9 scenes",
    });
    expect(group?.captures[1]).toMatchObject({
      layerId: "imagery-old",
      live: false,
      areaLabel: "Pacaya-Samiria",
    });
    expect(group?.captures[0].thumbnailUrl).toContain("/8/128/128");
  });

  it("labels the group after the live capture's provider", () => {
    const group = buildImageryGroup(
      [imageryLayer("imagery-planet:2026-07", {}, planetMeta)],
      false
    );
    expect(group?.subtitle).toBe("Planet · Monthly mosaic");
    expect(group?.captures[0].metaLabel).toBe("Planet");
  });

  it("carries Planet's full metadata and the live capture's date", () => {
    const planet = buildImageryGroup(
      [imageryLayer("imagery-planet:2026-07", {}, planetMeta)],
      false
    );
    expect(planet?.metadata).toBe(PLANET_METADATA);
    expect(planet?.imageDate).toBe("2026-07-01");

    const sentinel = buildImageryGroup([imageryLayer("imagery-new")], false);
    expect(sentinel?.metadata).toBeUndefined();
  });

  it("dates every Planet capture, including the undated latest mosaic", () => {
    const group = buildImageryGroup(
      [
        imageryLayer(
          "imagery-planet:2025-08",
          {},
          {
            ...planetMeta,
            start_date: "2025-08-01",
            end_date: "2025-08-31",
            target_date: "2025-08-01",
          }
        ),
        imageryLayer(
          "imagery-planet:2026-08",
          {},
          {
            ...planetMeta,
            start_date: "2026-08-01",
            end_date: "2026-08-31",
            target_date: null,
          }
        ),
      ],
      false
    );
    expect(group?.captures.map((c) => c.dateLabel)).toEqual([
      "Aug 2025",
      "Aug 2026",
    ]);
  });

  it("returns an updating stub when no capture has landed yet", () => {
    const group = buildImageryGroup([], true);
    expect(group).toMatchObject({
      kind: "imagery",
      updating: true,
      captures: [],
      params: [],
      areaCount: 0,
    });
    expect(group?.info).toBeUndefined();
  });
});

describe("buildImageryGroup with a client-rendered capture", () => {
  const request = {
    aois: [{ source: "gadm", srcId: "PER.11.3_1" }],
    aoiNames: ["Paracas"],
    targetDate: "2026-06-15",
    windowDays: 7,
    maxCloudCover: 20,
    maxItems: 50,
    sort: "cloud" as const,
  };
  const scene = {
    id: "s",
    bbox: [0, 0, 1, 1] as [number, number, number, number],
    datetime: "2026-06-14T15:00:00Z",
    cloudCover: 4,
    nodata: 0,
    gridCode: "MGRS-18LTM",
    visualHref: "https://cogs/TCI.tif",
    thumbnailHref: "https://cogs/preview.jpg",
    rank: 0,
  };
  const clientLayer = (status: CaptureStatus, scenes = [scene]): Layer => ({
    id: "imagery-token",
    name: "Satellite Imagery",
    type: "raster",
    visible: true,
    minzoom: 8,
    imagery: {
      provider: "sentinel-2",
      mosaicId: "token",
      targetDate: "2026-06-15",
      windowDays: 7,
      maxCloudCover: 20,
      aoiNames: ["Paracas"],
      itemCount: scenes.length,
    },
    sentinel2:
      status === "searching"
        ? { request, status }
        : {
            request,
            status,
            scenes,
            summary: { itemCount: scenes.length },
            found: scenes.length,
          },
  });

  // A Planet capture added after the Sentinel-2 one: newest, so listed first.
  const planetLayer = (visible: boolean): Layer => ({
    id: "imagery-planet",
    name: "Satellite Imagery",
    type: "raster",
    visible,
    tileUrl: "https://tiles.example.com/{z}/{x}/{y}.png",
    imagery: toLayerImagery({ ...planetMeta, mosaic_id: "planet" }),
  });

  it("follows the capture on the map, not the newest, in list order", () => {
    const group = buildImageryGroup(
      [planetLayer(false), clientLayer("ok")],
      false
    )!;
    expect(group.captures.map((c) => [c.layerId, c.live])).toEqual([
      ["imagery-planet", false],
      ["imagery-token", true],
    ]);
    // The live capture's Edit and chips, not Planet's.
    expect(group.sentinel2).toEqual({ request, status: "ok" });
    expect(group.params).toContainEqual({ label: "SCENES", value: "1" });
  });

  it("describes the newest capture but marks none live when none shows", () => {
    const group = buildImageryGroup(
      [planetLayer(false), { ...clientLayer("ok"), visible: false }],
      false
    )!;
    expect(group.captures.every((c) => !c.live)).toBe(true);
    expect(group.subtitle).toBe("Planet · Monthly mosaic");
    expect(group.sentinel2).toBeUndefined();
  });

  it("exposes the live request for the focus editor", () => {
    const group = buildImageryGroup([clientLayer("ok")], false)!;
    expect(group.sentinel2).toEqual({ request, status: "ok" });
    expect(group.updating).toBe(false);
  });

  it("shows which scenes are on top as a chip", () => {
    const group = buildImageryGroup([clientLayer("ok")], false)!;
    expect(group.params).toContainEqual({
      label: "ON TOP",
      value: "least cloudy",
    });
  });

  it("hands the scenes to the thumbnail instead of a URL", () => {
    const group = buildImageryGroup([clientLayer("ok")], false)!;
    expect(group.captures[0].thumbnailUrl).toBeUndefined();
    expect(group.captures[0].thumbnail?.scenes[0].thumbnailHref).toBe(
      "https://cogs/preview.jpg"
    );
    expect(group.thumbnail?.scenes).toHaveLength(1);
  });

  it("shows the updating state while the scene search runs", () => {
    expect(
      buildImageryGroup([clientLayer("searching", [])], false)!.updating
    ).toBe(true);
  });

  it("explains an empty or failed search in the note", () => {
    expect(
      buildImageryGroup([clientLayer("no_scenes", [])], false)!.note
    ).toMatch(/No Sentinel-2 scenes/);
    expect(
      buildImageryGroup([clientLayer("too_large", [])], false)!.note
    ).toMatch(/too large/);
  });

  it("shows the scene count as a chip", () => {
    const group = buildImageryGroup([clientLayer("ok")], false)!;
    expect(group.params).toContainEqual({ label: "SCENES", value: "1" });
  });

  it("leaves tiler captures without Edit state", () => {
    const tiler: Layer = {
      ...clientLayer("ok"),
      sentinel2: undefined,
      tileUrl: "https://tiles/{z}/{x}/{y}.png",
    };
    expect(buildImageryGroup([tiler], false)!.sentinel2).toBeUndefined();
  });
});

describe("imageryCitation", () => {
  const accessedOn = new Date(2026, 9, 6);

  it("fills the image year and access date", () => {
    expect(
      imageryCitation(PLANET_METADATA.citation, "2025-08-01", accessedOn)
    ).toBe(
      "Image © 2025 Planet Labs Inc. Accessed through Global Nature Watch Horizon on 6 October 2026. www.horizon.globalnaturewatch.org"
    );
  });

  it("leaves the year placeholder when the capture has no date", () => {
    expect(
      imageryCitation(PLANET_METADATA.citation, undefined, accessedOn)
    ).toContain("Image © [year of image] Planet Labs Inc.");
  });
});

describe("imageryZoomTarget", () => {
  const layer = (overrides: Partial<Layer>): Layer =>
    ({
      id: "imagery-planet:2026-07",
      name: "Satellite Imagery",
      type: "raster",
      visible: true,
      minzoom: 10,
      bounds: [-56, -12, -55, -11],
      imagery: planetMeta,
      ...overrides,
    }) as Layer;

  it("targets the minzoom over the middle of the AOI while zoomed out", () => {
    expect(imageryZoomTarget([layer({})], 8.5)).toEqual({
      zoom: 10,
      center: [-55.5, -11.5],
    });
  });

  it("centres on the newest visible capture's AOI", () => {
    const target = imageryZoomTarget(
      [
        layer({ visible: false, bounds: [0, 0, 2, 2] }),
        layer({ bounds: [10, 10, 12, 12] }),
        layer({ bounds: [20, 20, 22, 22] }),
      ],
      5
    );
    expect(target?.center).toEqual([11, 11]);
  });

  it("centres antimeridian-crossing bounds on the antimeridian", () => {
    expect(
      imageryZoomTarget([layer({ bounds: [170, -10, -170, 10] })], 5)?.center
    ).toEqual([180, 0]);
    expect(
      imageryZoomTarget([layer({ bounds: [175, -10, -165, 10] })], 5)?.center
    ).toEqual([-175, 0]);
  });

  it("leaves the centre unset when the imagery has no bounds", () => {
    expect(
      imageryZoomTarget([layer({ bounds: undefined })], 5)?.center
    ).toBeUndefined();
  });

  it("is undefined once the map reaches the minzoom", () => {
    expect(imageryZoomTarget([layer({})], 10)).toBeUndefined();
    expect(imageryZoomTarget([layer({})], 12)).toBeUndefined();
  });

  it("ignores hidden captures and non-imagery layers", () => {
    expect(imageryZoomTarget([layer({ visible: false })], 5)).toBeUndefined();
    expect(
      imageryZoomTarget([layer({ imagery: undefined })], 5)
    ).toBeUndefined();
  });

  it("targets the highest floor so every visible capture renders", () => {
    expect(
      imageryZoomTarget([layer({ minzoom: 8 }), layer({ minzoom: 10 })], 9)
        ?.zoom
    ).toBe(10);
  });

  it("is undefined before the map has a zoom", () => {
    expect(imageryZoomTarget([layer({})], undefined)).toBeUndefined();
  });
});

describe("imageryThumbnailUrl", () => {
  const template = "https://tiles.example.com/{z}/{x}/{y}.png?url=s3";

  it("substitutes the centre tile at a zoom matching the extent", () => {
    // 2°×2° extent centred on (0,0): zoom = ceil(log2(360/2)) = 8, centre
    // tile of the 256×256 grid.
    expect(imageryThumbnailUrl(template, [-1, -1, 1, 1])).toBe(
      "https://tiles.example.com/8/128/128.png?url=s3"
    );
  });

  it("clamps the zoom to the mosaic's range", () => {
    const url = imageryThumbnailUrl(template, [-1, -1, 1, 1], 10, 14);
    expect(url).toContain("/10/");
    const wide = imageryThumbnailUrl(template, [-170, -60, 170, 60], 8, 14);
    expect(wide).toContain("/8/");
  });

  it("returns undefined without bounds or with a degenerate extent", () => {
    expect(imageryThumbnailUrl(template)).toBeUndefined();
    expect(imageryThumbnailUrl(template, [10, 10, 10, 10])).toBeUndefined();
  });
});

describe("imageryCardDescription", () => {
  const meta = toImageryMeta({
    provider: "sentinel-2",
    start_date: "2026-06-12",
    end_date: "2026-06-16",
    target_date: "2026-06-15",
    max_cloud_cover: 50,
  });

  it("gives the acquired dates, cloud limit and provider", () => {
    expect(imageryCardDescription(meta)).toBe(
      "Jun 12–16 · cloud <50% · Sentinel-2"
    );
  });

  it("shows the search state while there are no dates", () => {
    expect(imageryCardDescription(meta, "searching")).toBe(
      "Searching scenes… · cloud <50% · Sentinel-2"
    );
    expect(imageryCardDescription(meta, "no_scenes")).toBe(
      "No scenes found · cloud <50% · Sentinel-2"
    );
  });

  it("says 'any' for a 100% cloud limit", () => {
    expect(imageryCardDescription({ ...meta, maxCloudCover: 100 })).toBe(
      "Jun 12–16 · cloud any · Sentinel-2"
    );
  });
});

describe("sceneCountParam", () => {
  const scene = { id: "s" } as never;
  const summary = { itemCount: 0 };

  it("shows the scenes drawn", () => {
    expect(
      sceneCountParam({
        status: "ok",
        scenes: [scene, scene],
        summary,
        found: 2,
      })
    ).toEqual([{ label: "SCENES", value: "2" }]);
  });

  it("shows the scenes found when the limits dropped some", () => {
    expect(
      sceneCountParam({
        status: "ok",
        scenes: [scene, scene],
        summary,
        found: 130,
      })
    ).toEqual([{ label: "SCENES", value: "2 of 130" }]);
  });

  it("shows zero when no scenes matched", () => {
    expect(
      sceneCountParam({ status: "no_scenes", scenes: [], summary, found: 0 })
    ).toEqual([{ label: "SCENES", value: "0" }]);
  });

  it("shows nothing while searching, for a too-large area or on error", () => {
    expect(sceneCountParam({ status: "searching" })).toEqual([]);
    for (const status of ["too_large", "error"] as const) {
      expect(
        sceneCountParam({ status, scenes: [], summary, found: 0 })
      ).toEqual([]);
    }
  });
});

describe("clientImageryRequest", () => {
  const request: Sentinel2Request = {
    aois: [{ source: "gadm", srcId: "PER.11.3_1" }],
    aoiNames: ["Paracas"],
    targetDate: "2026-06-15",
    windowDays: 30,
    maxCloudCover: 50,
    maxItems: 50,
    sort: "cloud",
  };
  const token = encodeRecipe(request);

  it("decodes the recipe of a Sentinel-2 payload", () => {
    expect(
      clientImageryRequest({
        provider: "sentinel-2",
        mosaic_id: token,
        aoi_names: ["Paracas"],
      })
    ).toEqual(request);
  });

  it("treats a missing provider as Sentinel-2", () => {
    expect(
      clientImageryRequest({ mosaic_id: token, aoi_names: ["Paracas"] })
    ).toEqual(request);
  });

  it("is null for Planet, even with a recipe-shaped id", () => {
    expect(
      clientImageryRequest({
        provider: "planet",
        mosaic_id: token,
        aoi_names: ["Paracas"],
      })
    ).toBeNull();
  });

  it("is null for a Sentinel-2 id that is not a recipe", () => {
    expect(
      clientImageryRequest({
        provider: "sentinel-2",
        mosaic_id: "abc",
        aoi_names: [],
      })
    ).toBeNull();
  });
});
