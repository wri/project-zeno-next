import convex from "@turf/convex";
import turfBbox from "@turf/bbox";
import type { BBox, Feature, FeatureCollection, Geometry } from "geojson";
import { searchRange, type Sentinel2Request } from "../model/request";

export const SENTINEL2_COLLECTION = "sentinel-2-l2a";

/**
 * The most items one search reads. The search must read every item of the
 * window: a smaller cap keeps only the clearest (or newest) items of the
 * whole area, which often all come from one satellite swath, and the MGRS
 * tiles outside it get no scene at all. selectScenes then keeps the best
 * scenes of each tile. 500 covers ±60 days over a 50,000 km² area (about
 * 12 tiles, a scene every 2-3 days each); items are small (`fields`).
 */
export const SEARCH_ITEM_CAP = 500;
/** Items per page; earth-search's maximum. */
export const SEARCH_PAGE_SIZE = 100;

/** The AOI geometries of a request, as one FeatureCollection. */
export function toFeatureCollection(
  shapes: (Feature | FeatureCollection | Geometry)[]
): FeatureCollection {
  const features = shapes.flatMap((shape): Feature[] => {
    if (shape.type === "FeatureCollection") return shape.features;
    if (shape.type === "Feature") return [shape];
    return [{ type: "Feature", properties: {}, geometry: shape }];
  });
  return { type: "FeatureCollection", features };
}

/** Authalic radius of WGS84 in km: a sphere of the ellipsoid's area. */
const AUTHALIC_RADIUS_KM = 6371.0072;

/**
 * One bbox per polygon. A stored shape that crosses the antimeridian is
 * split into parts at ±180°, so no part's bbox crosses it.
 */
function partBoxes(geometry: Geometry): BBox[] {
  if (geometry.type === "GeometryCollection") {
    return geometry.geometries.flatMap(partBoxes);
  }
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.map((coordinates) =>
      turfBbox({ type: "Polygon", coordinates }, { recompute: true })
    );
  }
  return [turfBbox(geometry, { recompute: true })];
}

/**
 * Degrees of longitude of the smallest arc that holds every span: 360 less
 * the largest gap between the merged arcs, so parts on both sides of the
 * antimeridian make a narrow arc. Each span is [west, east], both in
 * -180..180 with west <= east.
 */
function combinedWidth(spans: [west: number, east: number][]): number {
  const merged: [number, number][] = [];
  for (const [west, east] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && west <= last[1]) last[1] = Math.max(last[1], east);
    else merged.push([west, east]);
  }
  // The gap that wraps round the antimeridian, then the gaps between arcs.
  let largestGap = merged[0][0] + 360 - merged[merged.length - 1][1];
  for (let i = 1; i < merged.length; i++) {
    largestGap = Math.max(largestGap, merged[i][0] - merged[i - 1][1]);
  }
  return 360 - largestGap;
}

/**
 * The area in km² that the AOI spreads over: the area of the bbox that holds
 * all its parts. This is the area the imagery covers, not the area of the
 * shapes: a river or a group of islands spreads over far more than its own
 * area. Same as `aoi_spread_km2` in the backend.
 */
export function spreadKm2(aoi: FeatureCollection): number {
  const boxes = aoi.features.flatMap((feature) =>
    feature.geometry ? partBoxes(feature.geometry) : []
  );
  if (boxes.length === 0) return 0;
  let south = Infinity;
  let north = -Infinity;
  const spans: [number, number][] = [];
  for (const [west, boxSouth, east, boxNorth] of boxes) {
    south = Math.min(south, boxSouth);
    north = Math.max(north, boxNorth);
    spans.push([west, east]);
  }
  const rad = Math.PI / 180;
  return (
    AUTHALIC_RADIUS_KM ** 2 *
    combinedWidth(spans) *
    rad *
    (Math.sin(north * rad) - Math.sin(south * rad))
  );
}

/**
 * The geometry the STAC search uses: the convex hull of the AOI.
 * earth-search stores footprints in Elasticsearch, which rejects some rings
 * that are valid GeoJSON (a repeated vertex, a zero-width spike); uploaded
 * custom areas often have them. A hull is always a valid ring with few
 * vertices, and it covers the AOI, so no scene that touches it is missed.
 * Same as `search_geometry` in the backend.
 */
export function searchGeometry(aoi: FeatureCollection): Geometry | null {
  return convex(aoi)?.geometry ?? null;
}

/** The POST /search body for a request (first page). */
export function buildSearchBody(
  request: Sentinel2Request,
  geometry: Geometry,
  today: string
): Record<string, unknown> {
  const { start, end } = searchRange(request, today);
  return {
    collections: [SENTINEL2_COLLECTION],
    intersects: geometry,
    datetime: `${start}T00:00:00Z/${end}T23:59:59Z`,
    // The filter is "less than", so a 100 % limit would still drop fully
    // clouded scenes: at 100 % there is no cloud filter.
    ...(request.maxCloudCover < 100
      ? { query: { "eo:cloud_cover": { lt: request.maxCloudCover } } }
      : {}),
    // Least cloudy first: if a window holds more than SEARCH_ITEM_CAP
    // items, the cap drops the cloudiest. Ranking (with nodata) happens
    // client-side in selectScenes.
    ...(request.sort === "cloud"
      ? {
          sortby: [{ field: "properties.eo:cloud_cover", direction: "asc" }],
        }
      : {}),
    limit: SEARCH_PAGE_SIZE,
    // Only what selectScenes reads; full items are ~10 kB each.
    fields: {
      include: [
        "id",
        "bbox",
        "properties.datetime",
        "properties.eo:cloud_cover",
        "properties.s2:nodata_pixel_percentage",
        "properties.grid:code",
        "properties.proj:epsg",
        "assets.visual",
        "assets.thumbnail",
      ],
    },
  };
}
