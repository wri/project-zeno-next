// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapRef } from "react-map-gl/maplibre";

import useMapStore from "@/app/store/mapStore";

const bounds: [[number, number], [number, number]] = [
  [-56, -12],
  [-54, -11],
];

function stubMap(width = 800) {
  const container = document.createElement("div");
  Object.defineProperties(container, {
    clientWidth: { value: width },
    clientHeight: { value: width ? 600 : 0 },
  });
  container.getBoundingClientRect = () => ({}) as DOMRect;
  const fitBounds = vi.fn();
  const mapRef = {
    getMap: () => ({
      fitBounds,
      getContainer: () => container,
      project: ([lng, lat]: [number, number]) => ({ x: lng, y: -lat }),
    }),
  } as unknown as MapRef;
  return { mapRef, fitBounds };
}

describe("mapStore zoom requested while the map is off screen", () => {
  let frames: FrameRequestCallback[];
  const nextFrame = () => frames.splice(0).forEach((cb) => cb(0));

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useMapStore.setState({ mapRef: null, pendingBounds: null });
  });

  it("frames the area once the map loads", () => {
    useMapStore.getState().flyToBounds(bounds);
    const map = stubMap();

    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds.mock.calls[0][0]).toEqual(bounds);
  });

  it("frames it only once", () => {
    useMapStore.getState().flyToBounds(bounds);
    const map = stubMap();
    useMapStore.getState().setMapRef(map.mapRef);
    useMapStore.getState().setMapRef(map.mapRef);
    nextFrame();

    expect(map.fitBounds).toHaveBeenCalledTimes(1);
  });

  it("leaves it for the visible map when a hidden one loads first", () => {
    useMapStore.getState().flyToBounds(bounds);
    const hidden = stubMap(0);
    const visible = stubMap();

    useMapStore.getState().setMapRef(hidden.mapRef);
    useMapStore.getState().setMapRef(visible.mapRef);
    nextFrame();

    expect(hidden.fitBounds).not.toHaveBeenCalled();
    expect(visible.fitBounds.mock.calls[0][0]).toEqual(bounds);
  });

  it("waits for the next map instead of framing one that has gone", () => {
    const gone = stubMap();
    useMapStore.getState().setMapRef(gone.mapRef);
    useMapStore.getState().clearMapRef(gone.mapRef);

    useMapStore.getState().flyToBounds(bounds);
    const next = stubMap();
    useMapStore.getState().setMapRef(next.mapRef);
    nextFrame();

    expect(gone.fitBounds).not.toHaveBeenCalled();
    expect(next.fitBounds.mock.calls[0][0]).toEqual(bounds);
  });

  it("keeps the current map when another one goes", () => {
    const other = stubMap();
    const current = stubMap();
    useMapStore.getState().setMapRef(current.mapRef);

    useMapStore.getState().clearMapRef(other.mapRef);

    expect(useMapStore.getState().mapRef).toBe(current.mapRef);
  });
});
