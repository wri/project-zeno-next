/**
 * The map workspace in the URL: one module parses and writes it.
 *
 *   /app?layers=tcl;canopy=30;years=2018-2022,integrated-alerts;hidden
 *       &areas=gadm:BRA.14_1,kba:16595
 *       &dates=2018-01-01..2022-12-31
 *       &view=-3.4,-52.1,5.2
 *       &v=1
 *
 * - `layers`: layer references, draw order, top first. An item is a public
 *   key, then `;name=value` parameters. `hidden` keeps a switched-off layer.
 *   An empty `layers=` means the user removed every dataset layer.
 * - `areas`: one item for each area layer, newest first. An item is
 *   `source:src_id`; a layer with several areas joins them with `+`.
 * - `dates`: the pinned date range, `start..end`.
 * - `view`: latitude, longitude, zoom.
 * - `v`: the grammar version.
 *
 * Writing merges into the current query and never rebuilds it, so `ff`,
 * `agent_profile`, `utm_*` and unknown parameters survive.
 *
 * See "Proposal: Map workspace state in the URL".
 */

import type { DateRange } from "@/src/shared/lib/iso-date";

export const MAP_URL_VERSION = "1";

/** The query parameters this module owns. */
export const MAP_URL_KEYS = ["layers", "areas", "dates", "view", "v"] as const;

/** At most this many items in `layers` and in `areas`. */
export const MAX_URL_ITEMS = 50;

export type LayerParamValue =
  | number
  | string
  | [number, number]
  | [string, string];

export interface LayerRef {
  key: string;
  params: Record<string, LayerParamValue>;
}

export interface LayerUrlEntry extends LayerRef {
  hidden?: boolean;
}

export interface AreaRef {
  source: string;
  srcId: string;
}

/** Where the camera is. */
export interface MapViewport {
  longitude: number;
  latitude: number;
  zoom: number;
}

export interface MapUrlState {
  view?: MapViewport;
  /** Undefined when the URL has no `layers`; empty for `layers=`. */
  layers?: LayerUrlEntry[];
  /** One entry for each area layer, newest first. */
  areas?: AreaRef[][];
  /** ISO dates. */
  dates?: DateRange;
}

const KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Characters the grammar uses as separators stay literal in the URL; all
// other characters in a value are percent-encoded.
const encodeValue = (value: string) =>
  encodeURIComponent(value).replace(/%3A/gi, ":").replace(/%2E/gi, ".");

function decodeValue(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** `start..end` as ISO dates, start not after end; null when it is not. */
function parseDateRange(text: string): DateRange | null {
  const [start, end, ...rest] = text.split("..");
  return rest.length === 0 &&
    ISO_DATE.test(start) &&
    ISO_DATE.test(end) &&
    start <= end
    ? { start, end }
    : null;
}

/** The decoded name of a `name=value` pair. */
function paramName(pair: string): string | null {
  const eq = pair.indexOf("=");
  return decodeValue(eq < 0 ? pair : pair.slice(0, eq));
}

/**
 * The comma list of a parameter: parsed items in order, at most
 * MAX_URL_ITEMS; anything unreadable or past the cap goes to `dropped`.
 */
function parseList<T>(
  text: string,
  parseItem: (item: string) => T | null,
  dropped: string[]
): T[] {
  const items: T[] = [];
  for (const item of text.split(",").filter(Boolean)) {
    const parsed = items.length < MAX_URL_ITEMS ? parseItem(item) : null;
    if (parsed) items.push(parsed);
    else dropped.push(decodeValue(item) ?? item);
  }
  return items;
}

const formatList = <T>(items: T[], formatItem: (item: T) => string) =>
  items.slice(0, MAX_URL_ITEMS).map(formatItem).join(",");

// ---------------------------------------------------------------------------
// Layer parameters: the store holds typed values, the URL holds text.

function formatParam(value: LayerParamValue): string {
  if (Array.isArray(value)) {
    const [start, end] = value;
    return typeof start === "number" ? `${start}-${end}` : `${start}..${end}`;
  }
  return String(value);
}

function parseParam(name: string, text: string): LayerParamValue | null {
  if (name === "years") {
    const match = /^(\d{4})-(\d{4})$/.exec(text);
    return match ? [Number(match[1]), Number(match[2])] : null;
  }
  if (name === "dates") {
    const range = parseDateRange(text);
    return range ? [range.start, range.end] : null;
  }
  if (name === "year" || name === "canopy") {
    return /^\d+$/.test(text) ? Number(text) : null;
  }
  return text === "" ? null : text;
}

function formatLayer(entry: LayerUrlEntry): string {
  const params = Object.entries(entry.params).map(
    ([name, value]) => `${name}=${encodeValue(formatParam(value))}`
  );
  return [entry.key, ...params, ...(entry.hidden ? ["hidden"] : [])].join(";");
}

function parseLayer(item: string): LayerUrlEntry | null {
  const [key, ...parts] = item.split(";");
  if (!KEY_PATTERN.test(key)) return null;
  const entry: LayerUrlEntry = { key, params: {} };
  for (const part of parts) {
    if (part === "hidden") {
      entry.hidden = true;
      continue;
    }
    const eq = part.indexOf("=");
    if (eq <= 0) return null;
    const name = part.slice(0, eq);
    const text = decodeValue(part.slice(eq + 1));
    const value = text === null ? null : parseParam(name, text);
    if (value === null) return null;
    entry.params[name] = value;
  }
  return entry;
}

// ---------------------------------------------------------------------------
// Areas

function formatArea(refs: AreaRef[]): string {
  return refs
    .map(
      (r) => `${encodeValue(r.source.toLowerCase())}:${encodeValue(r.srcId)}`
    )
    .join("+");
}

function parseArea(item: string): AreaRef[] | null {
  const refs: AreaRef[] = [];
  for (const part of item.split("+")) {
    const colon = part.indexOf(":");
    if (colon <= 0 || colon === part.length - 1) return null;
    const source = decodeValue(part.slice(0, colon));
    const srcId = decodeValue(part.slice(colon + 1));
    if (!source || !srcId) return null;
    refs.push({ source: source.toLowerCase(), srcId });
  }
  return refs;
}

// ---------------------------------------------------------------------------
// Parse and write

/**
 * The raw text of each parameter. URLSearchParams turns `+` into a space,
 * and the grammar uses `+`, so the query is split by hand.
 */
function rawParams(search: string): Map<string, string> {
  const params = new Map<string, string>();
  for (const pair of search.replace(/^\?/, "").split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const name = paramName(pair);
    if (name && !params.has(name)) {
      params.set(name, eq < 0 ? "" : pair.slice(eq + 1));
    }
  }
  return params;
}

export interface ParsedMapUrl {
  state: MapUrlState;
  /** Items that could not be read, as written in the URL. */
  dropped: string[];
}

/** The map state in a query string. Bad items are dropped, not fatal. */
export function parseMapSearch(search: string): ParsedMapUrl {
  const raw = rawParams(search);
  const state: MapUrlState = {};
  const dropped: string[] = [];

  const view = raw.get("view");
  if (view !== undefined) {
    const parts = view.split(",").map(Number);
    const [latitude, longitude, zoom] = parts;
    if (
      parts.length === 3 &&
      parts.every(Number.isFinite) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180 &&
      zoom >= 0 &&
      zoom <= 24
    ) {
      state.view = { latitude, longitude, zoom };
    } else {
      dropped.push(`view=${view}`);
    }
  }

  const layers = raw.get("layers");
  if (layers !== undefined) {
    state.layers = parseList(layers, parseLayer, dropped);
  }

  const areas = raw.get("areas");
  if (areas !== undefined) {
    state.areas = parseList(areas, parseArea, dropped);
  }

  const dates = raw.get("dates");
  if (dates !== undefined) {
    const range = parseDateRange(dates);
    if (range) state.dates = range;
    else dropped.push(`dates=${dates}`);
  }

  return { state, dropped };
}

const round = (value: number, digits: number) =>
  Number(value.toFixed(digits)).toString();

/**
 * The query string with `state` in it. Parameters this module does not own
 * keep their text and their order. An undefined field removes its parameter.
 */
export function writeMapSearch(search: string, state: MapUrlState): string {
  const kept = search
    .replace(/^\?/, "")
    .split("&")
    .filter((pair) => {
      if (!pair) return false;
      return !(MAP_URL_KEYS as readonly string[]).includes(
        paramName(pair) ?? ""
      );
    });

  const owned: string[] = [];
  if (state.layers !== undefined) {
    owned.push(`layers=${formatList(state.layers, formatLayer)}`);
  }
  if (state.areas !== undefined && state.areas.length > 0) {
    owned.push(`areas=${formatList(state.areas, formatArea)}`);
  }
  if (state.dates) {
    owned.push(`dates=${state.dates.start}..${state.dates.end}`);
  }
  if (state.view) {
    const { latitude, longitude, zoom } = state.view;
    owned.push(
      `view=${round(latitude, 4)},${round(longitude, 4)},${round(zoom, 2)}`
    );
  }
  if (owned.length > 0) owned.push(`v=${MAP_URL_VERSION}`);

  const query = [...kept, ...owned].join("&");
  return query ? `?${query}` : "";
}

/** Only the map parameters of a query string, for links to the map. */
export function mapParamsOf(search: string): string {
  const raw = rawParams(search);
  return MAP_URL_KEYS.filter((key) => raw.has(key))
    .map((key) => `${key}=${raw.get(key)}`)
    .join("&");
}
