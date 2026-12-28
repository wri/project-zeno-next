import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";

import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import {
  areaSelectionLayer,
  fetchAndRegisterAoi,
} from "@/app/store/chat-tools/pickAoi";
import {
  customAreaRef,
  isAreaLayer,
  type Layer,
} from "@/app/store/layerManagerSlice";
import type { AOI } from "@/src/entities/aoi";
import { addDefaultLayerIfEmpty } from "@/app/hooks/useDefaultMapLayer";
import { seedDefaultDatasetLayer } from "@/app/utils/defaultMapLayers";
import { fetchGeometry } from "@/app/utils/geometryClient";
import {
  isUrlLayer,
  layersFromResolved,
  resolveLayerRefs,
} from "@/app/utils/layerRefs";
import {
  parseMapSearch,
  writeMapSearch,
  type AreaRef,
  type MapUrlState,
  type ParsedMapUrl,
} from "@/app/utils/mapUrlState";
import { useRouter, useSearchParams } from "@/src/shared/lib/router";
import { toaster } from "@/src/shared/ui/toaster";

/*
 * The URL is read once, when the map page first mounts in this document (a
 * load or a reload). After that the stores are the truth and the URL follows
 * them: in-app navigation (a dashboard and back, a new conversation) keeps
 * the map in memory and must not hydrate it again.
 */

interface UrlSession {
  parsed: ParsedMapUrl;
  hydration: Promise<void> | null;
  /** True once hydration has finished; a later mount writes at once. */
  done: boolean;
}

let session: UrlSession | null = null;

/** Forget the URL session. Tests only. */
export function resetMapUrlSession(): void {
  session = null;
}

const CUSTOM_SOURCE = "custom";

const ISO_FORMAT = "yyyy-MM-dd";

/**
 * Starts the session and applies the parts of the URL that need no request:
 * the view and the pinned dates. It runs while the layout renders, before
 * the map mounts and reads its first view from the store.
 */
function startSession(): UrlSession {
  if (session) return session;
  const parsed = parseMapSearch(window.location.search);
  const { view, dates } = parsed.state;
  if (view) {
    useMapStore.getState().setViewport(view);
  }
  if (dates) {
    useChatStore.getState().setDateRange({
      start: parseISO(dates.start),
      end: parseISO(dates.end),
    });
  }
  session = { parsed, hydration: null, done: false };
  return session;
}

async function restoreLayers(
  state: MapUrlState,
  defaultDatasetId: number
): Promise<string[]> {
  const entries = state.layers ?? [];
  if (entries.length === 0) return [];
  let results;
  try {
    results = await resolveLayerRefs(entries);
  } catch (error) {
    console.error("Could not restore the map layers from the link", error);
    // The areas load at the same time, so the map may already hold one: only
    // a dataset layer may keep the default off.
    seedDefaultDatasetLayer(defaultDatasetId);
    return entries.map((e) => e.key);
  }

  const { removeDatasetLayers, addLayer } = useMapStore.getState();
  removeDatasetLayers();
  const dropped: string[] = [];
  results.forEach((result, index) => {
    if (!result.resolved) {
      dropped.push(result.key);
      return;
    }
    const layers = layersFromResolved(result);
    if (layers.length === 0) {
      dropped.push(result.key);
      return;
    }
    const visible = !entries[index]?.hidden;
    layers.forEach((layer) => addLayer({ ...layer, visible }));
  });
  return dropped;
}

/** Fetch one area's geometry and register it. Resolves to the areas found. */
async function loadArea(refs: AreaRef[]): Promise<AOI[]> {
  const fetched = await Promise.allSettled(
    refs.map((ref) => fetchGeometry(ref.source, ref.srcId))
  );
  const aois: AOI[] = fetched.flatMap((result, index) =>
    result.status === "fulfilled"
      ? [
          {
            name: String(result.value.name ?? refs[index].srcId),
            source: String(result.value.source ?? refs[index].source),
            src_id: String(result.value.src_id ?? refs[index].srcId),
            subtype: String(result.value.subtype ?? ""),
            geometry: result.value.geometry,
          },
        ]
      : []
  );
  const { addToRegistry } = useMapStore.getState();
  await Promise.all(aois.map((aoi) => fetchAndRegisterAoi(aoi, addToRegistry)));
  return aois;
}

/** Add the layer for the areas found; true when every area was found. */
function addAreaLayer(aois: AOI[], expected: number): boolean {
  if (aois.length === 0) return false;
  const { addLayer } = useMapStore.getState();
  const [first] = aois;
  if (aois.length === 1 && first.source === CUSTOM_SOURCE) {
    // A custom area is keyed by its id, as the Areas panel keys it. Its ref
    // is the one fetchAndRegisterAoi registered.
    addLayer({
      id: first.src_id,
      name: first.name,
      type: "geojson",
      visible: true,
      featureRefs: [customAreaRef({ id: first.src_id, name: first.name })],
    });
  } else {
    const name = aois.map((aoi) => aoi.name).join(", ");
    addLayer(areaSelectionLayer({ name, aois }));
  }
  return aois.length === expected;
}

async function restoreAreas(state: MapUrlState): Promise<string[]> {
  // The URL lists the newest area first; the store appends, newest last.
  const entries = [...(state.areas ?? [])].reverse();
  // Every fetch starts at once; the layers are added in order after.
  const loaded = entries.map((refs) => loadArea(refs).catch(() => [] as AOI[]));
  const dropped: string[] = [];
  for (const [index, refs] of entries.entries()) {
    const aois = await loaded[index];
    if (!addAreaLayer(aois, refs.length)) {
      dropped.push(refs.map((r) => `${r.source}:${r.srcId}`).join("+"));
    }
  }
  return dropped;
}

async function hydrate(
  parsed: ParsedMapUrl,
  defaultDatasetId: number
): Promise<void> {
  // First, before any await: once an area layer is on the map the default
  // layer would not be added. An empty `layers=` means no dataset layers.
  if (parsed.state.layers === undefined)
    addDefaultLayerIfEmpty(defaultDatasetId);
  const [droppedLayers, droppedAreas] = await Promise.all([
    restoreLayers(parsed.state, defaultDatasetId),
    restoreAreas(parsed.state),
  ]);
  const dropped = [...parsed.dropped, ...droppedLayers, ...droppedAreas];
  if (dropped.length > 0) {
    toaster.create({
      type: "warning",
      title: "Part of the map link could not be restored",
      description: `Not shown: ${dropped.join(", ")}`,
    });
  }
}

/** The map state in the stores, as the URL holds it. */
export function mapUrlStateFromStores(): MapUrlState {
  const { layers, viewport } = useMapStore.getState();
  const { dateRange } = useChatStore.getState();
  const areaRefs = (layer: Layer): AreaRef[] =>
    (layer.featureRefs ?? []).flatMap((ref) =>
      ref.srcId ? [{ source: ref.source, srcId: ref.srcId }] : []
    );
  return {
    layers: layers.filter(isUrlLayer).map((layer) => ({
      key: layer.layerRef.key,
      params: layer.layerRef.params,
      ...(layer.visible ? {} : { hidden: true }),
    })),
    areas: layers
      .filter(isAreaLayer)
      .map(areaRefs)
      .filter((refs) => refs.length > 0)
      .reverse(),
    dates: dateRange
      ? {
          start: format(dateRange.start, ISO_FORMAT),
          end: format(dateRange.end, ISO_FORMAT),
        }
      : undefined,
    view: viewport ?? undefined,
  };
}

const WRITE_DELAY_MS = 300;

/**
 * Keeps the map page and its URL in step: restores the map from the URL on
 * load, then writes every map change to the URL with `replace`, so the Back
 * button is not filled with map moves.
 */
export function useMapUrlState(isReady: boolean, defaultDatasetId: number) {
  const [current] = useState(startSession);
  const [writing, setWriting] = useState(current.done);
  const router = useRouter();
  // A navigation can drop the map parameters (a new conversation, a link
  // with no query), so the URL is written again whenever it changes.
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!isReady || writing) return;
    let active = true;
    current.hydration ??= hydrate(current.parsed, defaultDatasetId).finally(
      () => {
        current.done = true;
      }
    );
    void current.hydration.then(() => {
      if (active) setWriting(true);
    });
    return () => {
      active = false;
    };
  }, [isReady, writing, current, defaultDatasetId]);

  useEffect(() => {
    if (!writing) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const write = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const search = window.location.search;
        const next = writeMapSearch(search, mapUrlStateFromStores());
        if (next !== search) {
          router.replace(`${window.location.pathname}${next}`, {
            scroll: false,
          });
        }
      }, WRITE_DELAY_MS);
    };
    write();
    const unsubscribeMap = useMapStore.subscribe((state, previous) => {
      if (
        state.layers !== previous.layers ||
        state.viewport !== previous.viewport
      ) {
        write();
      }
    });
    const unsubscribeChat = useChatStore.subscribe((state, previous) => {
      if (state.dateRange !== previous.dateRange) write();
    });
    return () => {
      clearTimeout(timer);
      unsubscribeMap();
      unsubscribeChat();
    };
  }, [writing, router, searchParams]);
}
