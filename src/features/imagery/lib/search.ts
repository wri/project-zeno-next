import convex from "@turf/convex";
import type { Feature, FeatureCollection, Geometry } from "geojson";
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

/** A longitude range on the circle: its west edge and its width in degrees. */
type LonSpan = [west: number, width: number];

/**
 * The longitude span of each part of a geometry, and the lowest and
 * highest latitude. Stored parts do not cross the antimeridian: a shape
 * that crosses it is split into parts at ±180°.
 */
function collectSpans(
  geometry: Geometry,
  spans: LonSpan[],
  lats: [number, number]
): void {
  const addPart = (positions: number[][]) => {
    if (positions.length === 0) return;
    let west = Infinity;
    let east = -Infinity;
    for (const [lon, lat] of positions) {
      west = Math.min(west, lon);
      east = Math.max(east, lon);
      lats[0] = Math.min(lats[0], lat);
      lats[1] = Math.max(lats[1], lat);
    }
    spans.push([west, east - west]);
  };
  switch (geometry.type) {
    case "Point":
      addPart([geometry.coordinates]);
      break;
    case "MultiPoint":
    case "LineString":
      addPart(geometry.coordinates);
      break;
    case "MultiLineString":
    case "Polygon":
      addPart(geometry.coordinates.flat());
      break;
    case "MultiPolygon":
      geometry.coordinates.forEach((polygon) => addPart(polygon.flat()));
      break;
    case "GeometryCollection":
      geometry.geometries.forEach((g) => collectSpans(g, spans, lats));
      break;
  }
}

/**
 * Degrees of longitude of the smallest arc that holds every span: 360 less
 * the largest gap between them, so parts on both sides of the antimeridian
 * make a narrow arc.
 */
function combinedWidth(spans: LonSpan[]): number {
  if (spans.some(([, width]) => width >= 360)) return 360;
  const merged: [number, number][] = [];
  for (const [west, width] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && west <= last[1]) last[1] = Math.max(last[1], west + width);
    else merged.push([west, west + width]);
  }
  const gaps = merged
    .slice(1)
    .map(([west], i) => west - merged[i][1])
    .concat(merged[0][0] + 360 - merged[merged.length - 1][1]);
  return 360 - Math.max(0, ...gaps);
}

/**
 * The area in km² that the AOI spreads over: the area of the bbox that holds
 * all its parts. This is the area the imagery covers, not the area of the
 * shapes: a river or a group of islands spreads over far more than its own
 * area. Same as `aoi_spread_km2` in the backend.
 */
export function spreadKm2(aoi: FeatureCollection): number {
  const spans: LonSpan[] = [];
  const lats: [number, number] = [Infinity, -Infinity];
  for (const feature of aoi.features) {
    if (feature.geometry) collectSpans(feature.geometry, spans, lats);
  }
  if (spans.length === 0) return 0;
  const rad = Math.PI / 180;
  return (
    AUTHALIC_RADIUS_KM ** 2 *
    combinedWidth(spans) *
    rad *
    (Math.sin(lats[1] * rad) - Math.sin(lats[0] * rad))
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
