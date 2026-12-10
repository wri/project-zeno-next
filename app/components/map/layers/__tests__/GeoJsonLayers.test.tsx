// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Each map source becomes an element holding its GeoJSON, so the test can
// read what the outline and the selection box are drawn from.
vi.mock("react-map-gl/maplibre", () => ({
  Source: ({
    id,
    data,
    children,
  }: {
    id: string;
    data: unknown;
    children: ReactNode;
  }) => (
    <div data-source-id={id} data-geojson={JSON.stringify(data)}>
      {children}
    </div>
  ),
  Layer: () => null,
  Marker: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../../AoiActionsMenu", () => ({ default: () => null }));
// layerManagerSlice lazily imports chatStore to fold layer changes into the
// sent context; stub it so that import can't outlive the test environment.
vi.mock("@/app/store/chatStore", () => ({
  default: { getState: () => ({ includeLayerInContext: () => {} }) },
}));

import useMapStore from "@/app/store/mapStore";
import { showCustomArea } from "@/app/utils/addCustomAreaToMap";
import GeoJsonLayers from "../GeoJsonLayers";

const square = (x: number): GeoJSON.Polygon => ({
  type: "Polygon",
  coordinates: [
    [
      [x, 0],
      [x, 1],
      [x + 1, 1],
      [x + 1, 0],
      [x, 0],
    ],
  ],
});

function sourceData(container: HTMLElement, idPrefix: string) {
  const el = container.querySelector(`[data-source-id^="${idPrefix}"]`);
  return JSON.parse(el!.getAttribute("data-geojson")!);
}

describe("GeoJsonLayers — a multi-part custom area", () => {
  beforeEach(() => {
    useMapStore.setState({ layers: [], geoJsonRegistry: [] });
  });

  it.each([
    ["drawn", [square(0), square(5)]],
    [
      "uploaded",
      [
        {
          type: "MultiPolygon",
          coordinates: [square(0).coordinates, square(5).coordinates],
        } satisfies GeoJSON.MultiPolygon,
      ],
    ],
  ])("outlines every part of a %s area and boxes them all", (_, geometries) => {
    showCustomArea({ id: "a1", name: "Two islands", geometries });

    const { container } = render(
      <ChakraProvider value={defaultSystem}>
        <GeoJsonLayers basemapTheme="light" />
      </ChakraProvider>
    );

    const outline = sourceData(container, "geojson-source-");
    expect(outline.geometry.coordinates).toEqual([
      square(0).coordinates,
      square(5).coordinates,
    ]);
    // The selection box runs from the first part's west edge to the second's
    // east edge.
    const box = sourceData(container, "bbox-source-");
    const xs = box.geometry.coordinates[0].map(([x]: number[]) => x);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 6]);
  });
});
