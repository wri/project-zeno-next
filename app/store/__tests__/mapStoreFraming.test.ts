// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapRef } from "react-map-gl/maplibre";

import { MAP_LEGEND_ATTR } from "@/src/shared/lib/exploration-layout/exploration-layout";
import useMapStore from "@/app/store/mapStore";
import useSidebarStore from "@/app/store/sidebarStore";

const MAP_WIDTH = 1920;
const MAP_HEIGHT = 1000;

function rect(left: number, top: number, width: number, height: number) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  } as DOMRect;
}

/** Registers the map in the store unless `register` is false (a map still to load). */
function stubMap({ register = true } = {}) {
  const container = document.createElement("div");
  Object.defineProperties(container, {
    clientWidth: { value: MAP_WIDTH },
    clientHeight: { value: MAP_HEIGHT },
  });
  container.getBoundingClientRect = () => rect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  const fitBounds = vi.fn();
  const mapRef = {
    getMap: () => ({
      fitBounds,
      getContainer: () => container,
      // Flat projection, 10px per degree: enough for the bounds' aspect.
      project: ([lng, lat]: [number, number]) => ({
        x: lng * 10,
        y: -lat * 10,
      }),
    }),
  } as unknown as MapRef;
  if (register) useMapStore.setState({ mapRef });
  return { fitBounds, container, mapRef };
}

/** A 420px legend `height` tall, 12px from the right edge and 28px off the bottom. */
function addLegend(container: HTMLElement, height: number) {
  const legend = document.createElement("div");
  legend.setAttribute(MAP_LEGEND_ATTR, "");
  legend.getBoundingClientRect = () =>
    rect(MAP_WIDTH - 432, MAP_HEIGHT - 28 - height, 420, height);
  container.append(legend);
}

function setDesktop(matches: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as never;
}

const wideBounds: [[number, number], [number, number]] = [
  [-56, -12],
  [-54, -11],
];

describe("mapStore framing", () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    useSidebarStore.setState({
      isChatFullSize: false,
      isChatCollapsed: false,
      dataCatalogOpen: false,
      areasPanelOpen: false,
      insightsPanelOpen: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useMapStore.setState({ mapRef: null, pendingBounds: null });
  });

  const nextFrame = () => frames.splice(0).forEach((cb) => cb(0));

  it("frames bounds clear of the compact chat panel on desktop", () => {
    setDesktop(true);
    const { fitBounds } = stubMap();

    useMapStore.getState().flyToBounds(wideBounds);
    nextFrame();

    expect(fitBounds.mock.calls[0][1].padding).toEqual({
      top: 50,
      bottom: 50,
      right: 50,
      left: 470,
    });
  });

  it("keeps even padding on mobile, where the chat is a bottom sheet", () => {
    setDesktop(false);
    const { fitBounds } = stubMap();

    useMapStore.getState().flyToBounds(wideBounds);
    nextFrame();

    expect(fitBounds.mock.calls[0][1].padding.left).toBe(50);
  });

  it("frames bounds clear of the legend in the bottom-right corner", () => {
    setDesktop(true);
    const { fitBounds, container } = stubMap();
    addLegend(container, 150);

    useMapStore.getState().flyToBounds(wideBounds);
    nextFrame();

    expect(fitBounds.mock.calls[0][1].padding).toEqual({
      top: 50,
      bottom: 228,
      right: 50,
      left: 470,
    });
  });

  it("measures the legend a frame later, once a just-added area has rendered", () => {
    setDesktop(true);
    const { fitBounds, container } = stubMap();

    useMapStore.getState().flyToBounds(wideBounds);
    expect(fitBounds).not.toHaveBeenCalled();
    addLegend(container, 70);
    nextFrame();

    expect(fitBounds.mock.calls[0][1].padding.bottom).toBe(148);
  });
});

describe("mapStore zoom requested while the map is off screen", () => {
  let frames: FrameRequestCallback[];
  const nextFrame = () => frames.splice(0).forEach((cb) => cb(0));

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    setDesktop(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useMapStore.setState({ mapRef: null, pendingBounds: null });
  });

  it("frames the area once the map loads", () => {
    useMapStore.getState().flyToBounds(wideBounds);
    const map = stubMap({ register: false });

    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds.mock.calls[0][0]).toEqual(wideBounds);
  });

  it("frames it only once", () => {
    useMapStore.getState().flyToBounds(wideBounds);
    const map = stubMap({ register: false });
    useMapStore.getState().setMapRef(map.mapRef);
    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds).toHaveBeenCalledTimes(1);
  });

  it("waits for the next map instead of framing one that has gone", () => {
    const gone = stubMap({ register: false });
    useMapStore.getState().setMapRef(gone.mapRef);
    useMapStore.getState().clearMapRef(gone.mapRef);

    useMapStore.getState().flyToBounds(wideBounds);
    const next = stubMap({ register: false });
    useMapStore.getState().setMapRef(next.mapRef);
    nextFrame();

    expect(gone.fitBounds).not.toHaveBeenCalled();
    expect(next.fitBounds.mock.calls[0][0]).toEqual(wideBounds);
  });

  it("drops a pending zoom when the map store resets", () => {
    useMapStore.getState().flyToBounds(wideBounds);

    useMapStore.getState().reset();
    const map = stubMap({ register: false });
    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds).not.toHaveBeenCalled();
  });

  it("frames a geometry asked for before the map loads", () => {
    useMapStore.getState().flyToGeoJson({
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-56, -12],
            [-54, -12],
            [-54, -11],
            [-56, -11],
            [-56, -12],
          ],
        ],
      },
    });
    const map = stubMap({ register: false });

    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds.mock.calls[0][0]).toEqual([
      [-56, -12],
      [-54, -11],
    ]);
  });

  it("applies dateline-crossing bounds normalised once the map loads", () => {
    useMapStore.getState().flyToBounds([
      [170, -10],
      [-170, 10],
    ]);
    const map = stubMap({ register: false });

    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds.mock.calls[0][0]).toEqual([
      [170, -10],
      [190, 10],
    ]);
  });

  it("keeps the current map when another one goes", () => {
    const other = stubMap({ register: false });
    const current = stubMap({ register: false });
    useMapStore.getState().setMapRef(current.mapRef);

    useMapStore.getState().clearMapRef(other.mapRef);

    expect(useMapStore.getState().mapRef).toBe(current.mapRef);
  });
});
