import "maplibre-gl/dist/maplibre-gl.css";
import "@/src/shared/lib/maplibre/maplibre-worker";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Box, Flex, Tag } from "@chakra-ui/react";
import { PolygonIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import turfBbox from "@turf/bbox";
import MapGl, {
  AttributionControl,
  Layer,
  Marker,
  NavigationControl,
  Source,
  useMap,
  type MapRef,
} from "react-map-gl/maplibre";

import {
  aoiBboxLinePaint,
  aoiBoundaryColors,
  aoiCasingPaint,
  aoiLinePaint,
} from "@/app/components/map/layers/aoiStyle";
import { useMapZoom } from "@/src/shared/lib/hooks/use-map-zoom";
import { buildBasemapTileUrl } from "@/src/shared/lib/maplibre/basemap-tile-url";
import { createBboxPolygon } from "@/src/shared/lib/bbox/bbox-utils";
import { fetchGeometry } from "@/app/utils/geometryClient";
import { registerPrimaryForestProtocol } from "@/src/shared/lib/maplibre/primary-forest-tile-protocol";
import type { MapAreaAoi, MapWidgetLayer } from "../lib/mapWidgets";
import {
  ImageryAnchor,
  ImageryStatusLabel,
  ImageryZoomPill,
  Sentinel2Layers,
  useSentinel2Scenes,
  type AoiGeometryLoader,
} from "@/src/features/imagery";
import DashboardMapLegend, {
  type MapWidgetOpacity,
} from "./DashboardMapLegend";

const MAPBOX_ACCESS_TOKEN = import.meta.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
// The explorer's default light basemap style.
const BASEMAP_STYLE = "devseed/cmazl5ws500bz01scaa27dqi4";
// The widget basemap is always light, and dashboards are single-area.
const AOI_COLORS = aoiBoundaryColors("light");
// An empty layer above the basemap and below the area outline: deck.gl draws
// client-rendered imagery just under it.
const IMAGERY_ANCHOR_ID = "widget-imagery-anchor";

// Geometries are immutable, so the query cache key is enough (shared with
// the area outline's query below).
const loadAoiGeometry: AoiGeometryLoader = async ({ source, srcId }) =>
  (await fetchGeometry(source, srcId)).geometry;

/**
 * Set on an export map's container: "false" while it is still fitting its area
 * or loading tiles, "true" once it has drawn everything it will draw. The
 * report page waits on it before opening the print dialog.
 */
export const PRINT_READY_ATTR = "data-print-ready";

/** Where the map's imagery notices sit: top centre, inside the map's edges. */
const MAP_NOTICE_POSITION = {
  position: "absolute",
  top: 2,
  left: "50%",
  transform: "translateX(-50%)",
  maxW: "calc(100% - 16px)",
} as const;

/**
 * Warns while the map is zoomed out past the imagery's min zoom: nothing draws
 * there, so the imagery otherwise looks like it never loaded. No button: the
 * map's own zoom buttons stay available. Not mounted in an export, which is a
 * picture of the area. Reads the zoom itself, so a zoom re-renders only this
 * pill, not the widget.
 */
function ImageryZoomWarning({ minZoom }: { minZoom: number }) {
  const zoom = useMapZoom(useMap().current);
  if (zoom === undefined || zoom >= minZoom) return null;
  return <ImageryZoomPill {...MAP_NOTICE_POSITION} pointerEvents="none" />;
}

/**
 * The map body of a `widget_type: "map"` dashboard card. Self-contained per
 * the handoff: renders the config's resolved `tile_url` directly (context
 * sub-layer beneath it), outlines the dashboard's area, and fits the
 * viewport to that area — or to the reserved `config.viewport` bbox
 * override, which wins when present.
 *
 * A layer whose `tileUrl` changes (the alerts widget re-dates its tiles per
 * period) gets a fresh raster source: see the tiles `<Source key>` below.
 */
export default function DashboardMapWidget({
  layer,
  aoi,
  bboxOverride,
  tall,
  fill,
  stretch,
  print = false,
}: {
  layer: MapWidgetLayer;
  /** The dashboard's (single) area — outline, label + default viewport fit. */
  aoi: MapAreaAoi | undefined;
  /** The reserved `config.viewport` bbox, which wins over the area fit when present. */
  bboxOverride?: [number, number, number, number];
  /** Full-width cards get a taller map. */
  tall?: boolean;
  /** Fills its container (the full-screen dialog) and allows scroll-zoom. */
  fill?: boolean;
  /**
   * Fills its container's height, never under 280px, without the dialog's
   * scroll-zoom: the alerts widget's map column, whose height the list
   * beside it sets.
   */
  stretch?: boolean;
  /** The export rendering (see `DashboardWidgetsGrid`). */
  print?: boolean;
}) {
  const mapRef = useRef<MapRef>(null);

  // Legend-controlled raster opacity (0–100). 80 matches the explorer's
  // default dataset opacity and the legend's default display value.
  const [opacity, setOpacity] = useState<MapWidgetOpacity>({
    main: 80,
    context: 80,
  });

  useEffect(() => {
    // Idempotent; needed here because the dashboard page never mounts the
    // main explorer map, which is the usual registration point.
    registerPrimaryForestProtocol();
  }, []);

  // The area geometry — shared across the dashboard's map widgets via the
  // query cache; geometries are immutable, so never refetch.
  const { data: geometry, isFetched: geometryFetched } = useQuery({
    queryKey: ["aoi-geometry", aoi?.source, aoi?.src_id],
    queryFn: () => fetchGeometry(aoi!.source, aoi!.src_id),
    enabled: !!aoi,
    staleTime: Infinity,
  });

  const aoiBbox = useMemo<[number, number, number, number] | null>(() => {
    if (!geometry?.geometry) return null;
    // Naive bbox — antimeridian-crossing areas get a wide box. Acceptable
    // here: dashboard AOIs don't carry a backend bbox to prefer.
    const [west, south, east, north] = turfBbox(geometry.geometry);
    return [west, south, east, north];
  }, [geometry]);

  const bounds = bboxOverride ?? aoiBbox;

  const fitToBounds = () => {
    if (!bounds || !mapRef.current) return;
    mapRef.current.fitBounds(
      [
        [bounds[0], bounds[1]],
        [bounds[2], bounds[3]],
      ],
      {
        // Extra top headroom: the area label chip hangs above the bbox corner.
        padding: { top: 56, right: 32, bottom: 32, left: 32 },
        duration: 0,
      }
    );
  };

  // The map and the geometry load in either order — fit on whichever
  // completes last (the effect covers late bounds, onLoad covers late maps).
  useEffect(fitToBounds, [bounds]);

  // Client-rendered Sentinel-2 imagery: search the scenes of the saved
  // request; deck.gl draws them (Sentinel2Layers below).
  const scenes = useSentinel2Scenes(layer.sentinel2, loadAoiGeometry);
  const imageryCaptures = useMemo(
    () =>
      layer.sentinel2 && scenes
        ? [
            {
              id: "widget-imagery",
              scenes: scenes.scenes,
              visible: true,
              opacity: opacity.main / 100,
            },
          ]
        : [],
    [layer.sentinel2, scenes, opacity.main]
  );
  // A search that found nothing to draw (the area is too large, no scene
  // matches, or it failed) is said on the map, as on the explorer: no zoom
  // or pan will draw imagery, so the empty map must not look like loading.
  const imageryStatus =
    scenes && scenes.status !== "ok" ? scenes.status : undefined;
  // The export also waits for the imagery: its search, then the scenes in
  // view (MapLibre's idle event does not cover deck.gl's tiles).
  const [imageryDrawn, setImageryDrawn] = useState(false);
  const onImageryLoad = useCallback(() => setImageryDrawn(true), []);
  const imagerySettled =
    !layer.sentinel2 ||
    (!!scenes && (scenes.scenes.length === 0 || imageryDrawn));

  // An export map is drawn once it knows its bounds (or that it has none) and
  // then goes idle: every tile loaded or failed. Printing any earlier saves
  // the world view, or blank tiles.
  const [loaded, setLoaded] = useState(false);
  const [mapDrawn, setDrawn] = useState(false);
  const drawn = mapDrawn && imagerySettled;
  const boundsSettled = !aoi || geometryFetched;
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!print || !loaded || !boundsSettled || !map) return;
    const done = () => setDrawn(true);
    map.once("idle", done);
    // An already idle map fires no further idle event until it repaints.
    map.triggerRepaint();
    return () => {
      map.off("idle", done);
    };
  }, [print, loaded, boundsSettled]);

  // Re-centre the area whenever the card resizes (size toggle, grid reflow,
  // window resize). The observer only sees the container; the latest fit
  // callback rides in a ref so we never re-observe.
  const containerRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef(fitToBounds);
  fitRef.current = fitToBounds;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      // Next frame, so MapLibre's own resize handling runs first.
      requestAnimationFrame(() => fitRef.current());
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const fills = fill || stretch;

  const legend = (
    <DashboardMapLegend
      layer={layer}
      opacity={opacity}
      onOpacityChange={(target, value) =>
        setOpacity((prev) => ({ ...prev, [target]: value }))
      }
      imageryScenes={scenes}
      print={print}
    />
  );

  const map = (
    <Box
      ref={containerRef}
      {...{ [PRINT_READY_ATTR]: print ? String(drawn) : undefined }}
      // A filling map takes the height its legend leaves free.
      flex={fills ? "1" : undefined}
      h={fills ? undefined : { base: "280px", md: tall ? "520px" : "360px" }}
      minH={stretch ? "280px" : 0}
      rounded="md"
      overflow="hidden"
      borderWidth="1px"
      borderColor="#DDE2F5"
    >
      <MapGl
        ref={mapRef}
        style={{ width: "100%", height: "100%" }}
        initialViewState={{ longitude: 0, latitude: 0, zoom: 1 }}
        onLoad={() => {
          setLoaded(true);
          fitToBounds();
        }}
        // No scroll-zoom in the page: the widget must not trap the wheel.
        // Pan/double-click zoom remain available; full screen allows it.
        scrollZoom={!!fill}
        // A report map is a picture of the area: moving it after it is drawn
        // would load new tiles that Save as PDF no longer waits for.
        interactive={!print}
        dragRotate={false}
        attributionControl={false}
        // Printing snapshots the WebGL canvas, which is blank without a
        // preserved drawing buffer. Only the export's maps pay its GPU cost;
        // the option is read once, when the map is created.
        canvasContextAttributes={
          print ? { preserveDrawingBuffer: true } : undefined
        }
      >
        {/* Also in the export: a reader of the PDF sees the empty map too. */}
        {imageryStatus && (
          <ImageryStatusLabel status={imageryStatus} {...MAP_NOTICE_POSITION} />
        )}
        {!print && loaded && layer.minZoom !== undefined && (
          <ImageryZoomWarning minZoom={layer.minZoom} />
        )}
        {/* The attribution stacks beneath the zoom buttons. */}
        {!print && (
          <NavigationControl position="bottom-left" showCompass={false} />
        )}
        <AttributionControl compact position="bottom-left" />
        <Source
          id="widget-basemap"
          type="raster"
          tiles={[
            buildBasemapTileUrl(
              BASEMAP_STYLE,
              MAPBOX_ACCESS_TOKEN,
              window.devicePixelRatio
            ),
          ]}
        >
          <Layer id="widget-basemap" type="raster" />
        </Source>
        {/* Anchor for client-rendered imagery: above the basemap, below
            the context/main rasters and the outline. */}
        <ImageryAnchor id={IMAGERY_ANCHOR_ID} />
        {imageryCaptures.length > 0 && (
          <Suspense fallback={null}>
            <Sentinel2Layers
              captures={imageryCaptures}
              beforeId={IMAGERY_ANCHOR_ID}
              onViewportLoad={onImageryLoad}
            />
          </Suspense>
        )}
        {/* Declaration order is stacking order: context under main, outline on top. */}
        {layer.context && (
          <Source
            id="widget-context"
            type="raster"
            tiles={[layer.context.tileUrl]}
            tileSize={256}
          >
            <Layer
              id="widget-context"
              type="raster"
              paint={{ "raster-opacity": opacity.context / 100 }}
            />
          </Source>
        )}
        {/* Keyed on the URL: a re-dated layer (the alerts widget's date
            range) is a fresh source, not a `setTiles` on the live one, which
            MapLibre renders through in a broken state. */}
        {layer.tileUrl && (
          <Source
            key={layer.tileUrl}
            id="widget-tiles"
            type="raster"
            tiles={[layer.tileUrl]}
            tileSize={256}
            // Spread only when set, as in DynamicTileLayers: an explicit
            // undefined becomes the source's minzoom in MapLibre.
            {...(layer.minZoom !== undefined ? { minzoom: layer.minZoom } : {})}
          >
            <Layer
              id="widget-tiles"
              type="raster"
              paint={{ "raster-opacity": opacity.main / 100 }}
            />
          </Source>
        )}
        {geometry?.geometry && (
          <Source id="widget-aoi" type="geojson" data={geometry.geometry}>
            {/* The explorer's boundary treatment: contrasting casing under
                the main line (shared paints, zoom-interpolated widths). */}
            <Layer
              id="widget-aoi-casing"
              type="line"
              paint={aoiCasingPaint(AOI_COLORS.casingColor)}
            />
            <Layer
              id="widget-aoi-line"
              type="line"
              paint={aoiLinePaint(AOI_COLORS.mainLineColor)}
            />
          </Source>
        )}
        {aoiBbox && (
          <Source
            id="widget-aoi-bbox"
            type="geojson"
            data={createBboxPolygon(aoiBbox)}
          >
            <Layer
              id="widget-aoi-bbox-line"
              type="line"
              paint={aoiBboxLinePaint(AOI_COLORS.mainLineColor)}
            />
          </Source>
        )}
        {/* Area label pinned to the bbox corner, as on the explorer map —
            minus the close trigger: a dashboard's area is fixed. */}
        {aoiBbox && aoi?.name && (
          <Marker
            longitude={aoiBbox[0]}
            latitude={aoiBbox[3]}
            anchor="bottom-left"
          >
            <Tag.Root
              colorPalette="primary"
              px={2}
              py={1}
              size="md"
              variant="solid"
              roundedBottom="none"
            >
              <Tag.StartElement>
                <PolygonIcon />
              </Tag.StartElement>
              <Tag.Label fontWeight="medium">{aoi.name}</Tag.Label>
            </Tag.Root>
          </Marker>
        )}
      </MapGl>
    </Box>
  );

  // The legend goes under the map, on screen and on paper: a dashboard map
  // is small, and nothing should cover it.
  return (
    <Flex direction="column" h={fills ? "100%" : undefined}>
      {map}
      {legend}
    </Flex>
  );
}
