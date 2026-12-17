import { describe, expect, it } from "vitest";
import type { Geometry, MultiPolygon, Polygon } from "geojson";
import {
  buildSearchBody,
  searchGeometry,
  spreadKm2,
  toFeatureCollection,
} from "../search";

const box = (
  west: number,
  south: number,
  east: number,
  north: number
): Polygon => ({
  type: "Polygon",
  coordinates: [
    [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      [west, south],
    ],
  ],
});

const square = (size: number) => box(0, 0, size, size);

const spread = (...shapes: Geometry[]) =>
  spreadKm2(toFeatureCollection(shapes));

describe("spreadKm2", () => {
  it("measures a 1° square at the equator as ~12,300 km²", () => {
    // On the authalic sphere: 12,364 km² (the WGS84 ellipsoid: 12,309).
    expect(spread(square(1))).toBeCloseTo(12_364, -1);
  });

  it("is about half as much for the same square at 60°", () => {
    expect(spread(box(0, 60, 1, 61)) / spread(square(1))).toBeCloseTo(0.5, 1);
  });

  it("measures the bbox of a thin diagonal shape, not its own area", () => {
    // A river-like strip from (0, 0) to (3, 3): little area, a 3° × 3° box.
    const strip: Polygon = {
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [3, 3],
          [3, 3.01],
          [0, 0.01],
          [0, 0],
        ],
      ],
    };
    expect(spread(strip)).toBeCloseTo(spread(box(0, 0, 3, 3.01)), 0);
    expect(spread(strip)).toBeGreaterThan(100_000);
  });

  it("holds all the parts in one bbox", () => {
    // Two 1° squares 9° apart spread over a 10° × 1° box.
    expect(spread(square(1), box(9, 0, 10, 1))).toBeCloseTo(
      spread(box(0, 0, 10, 1)),
      0
    );
  });

  it("merges a part that lies inside the longitudes of another", () => {
    // An islet within the main island's longitudes adds no width.
    const parts: MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [box(0, 0, 10, 1).coordinates, box(2, 0, 3, 1).coordinates],
    };
    expect(spread(parts)).toBeCloseTo(spread(box(0, 0, 10, 1)), 0);
  });

  it("is narrow for parts on both sides of the antimeridian", () => {
    // A shape split at ±180°, as stored: 2° wide, not 360°.
    const parts: MultiPolygon = {
      type: "MultiPolygon",
      coordinates: [
        box(179, 0, 180, 1).coordinates,
        box(-180, 0, -179, 1).coordinates,
      ],
    };
    expect(spread(parts)).toBeCloseTo(spread(box(0, 0, 2, 1)), 0);
  });

  it("is 360° wide for a shape around a pole", () => {
    // Antarctica's parts span every longitude.
    expect(spread(box(-180, -90, 180, -60))).toBeGreaterThan(10_000_000);
  });

  it("is 0 for no geometry", () => {
    expect(spreadKm2({ type: "FeatureCollection", features: [] })).toBe(0);
  });
});

describe("searchGeometry", () => {
  it("is the convex hull of all the AOI parts", () => {
    const hull = searchGeometry(
      toFeatureCollection([
        square(1),
        {
          type: "Feature",
          properties: {},
          geometry: { type: "Point", coordinates: [3, 3] },
        },
      ])
    ) as Polygon;
    expect(hull.type).toBe("Polygon");
    const xs = hull.coordinates[0].map(([x]) => x);
    expect(Math.max(...xs)).toBe(3);
  });
});

describe("buildSearchBody", () => {
  it("searches the window, the cloud limit and the hull", () => {
    const body = buildSearchBody(
      {
        aois: [{ source: "gadm", srcId: "X" }],
        aoiNames: [],
        targetDate: "2026-06-15",
        windowDays: 7,
        maxCloudCover: 20,
        maxItems: 50,
        sort: "cloud" as const,
      },
      square(1),
      "2026-11-25"
    );
    expect(body).toMatchObject({
      collections: ["sentinel-2-l2a"],
      datetime: "2026-06-08T00:00:00Z/2026-06-22T23:59:59Z",
      query: { "eo:cloud_cover": { lt: 20 } },
      // Full pages, whatever maxItems says: the search reads the window.
      limit: 100,
      intersects: square(1),
    });
  });

  it("has no cloud filter at a 100 % limit", () => {
    const body = buildSearchBody(
      {
        aois: [{ source: "gadm", srcId: "X" }],
        aoiNames: [],
        targetDate: "2026-06-15",
        windowDays: 3,
        maxCloudCover: 100,
        maxItems: 50,
        sort: "cloud" as const,
      },
      square(1),
      "2026-11-25"
    );
    expect(body.query).toBeUndefined();
    expect(body.datetime).toBe("2026-06-12T00:00:00Z/2026-06-18T23:59:59Z");
  });

  it("asks for the least cloudy scenes first, unless sorted by date", () => {
    const request = {
      aois: [{ source: "gadm", srcId: "X" }],
      aoiNames: [],
      targetDate: "2026-06-15",
      windowDays: 7,
      maxCloudCover: 50,
      maxItems: 50,
      sort: "cloud" as const,
    };
    expect(buildSearchBody(request, square(1), "2026-11-25").sortby).toEqual([
      { field: "properties.eo:cloud_cover", direction: "asc" },
    ]);
    expect(
      buildSearchBody({ ...request, sort: "date" }, square(1), "2026-11-25")
        .sortby
    ).toBeUndefined();
  });
});
