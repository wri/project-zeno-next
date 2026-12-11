// @vitest-environment happy-dom
/**
 * The What's new panel opens by itself while its updates are unread (except
 * on a ?prompt= visit, when storage is blocked, or when its parent holds it
 * back as it mounts), and closing it marks them as read.
 *
 * Its "try it" buttons: a boundary action shows its layer over faded tree
 * cover loss and frames an area (waiting for the map when it isn't loaded),
 * a prompt action asks the assistant in a new chat (but not while a response
 * streams or the user is out of prompts), a link action opens its page. Each
 * closes the panel.
 */
import { ChakraProvider } from "@chakra-ui/react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import system from "@/src/shared/ui/theme";
import { DATASET_IDS } from "@/app/constants/datasets";
import {
  WHATS_NEW_STORAGE_KEY,
  isWhatsNewUnread,
  openWhatsNew,
} from "@/app/hooks/useWhatsNew";
import useAuthStore from "@/app/store/authStore";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import useSidebarStore from "@/app/store/sidebarStore";
import {
  WHATS_NEW_FEATURES,
  type BoundaryAction,
  type LinkAction,
  type PromptAction,
  type WhatsNewFeature,
} from "../whatsNewFeatures";

const router = vi.hoisted(() => ({ pathname: "/app", push: vi.fn() }));

vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => router.pathname,
  useRouter: () => ({ push: router.push }),
}));

import WhatsNewModal from "../WhatsNewModal";

const boundaryFeature = WHATS_NEW_FEATURES.find(
  (f) => f.action?.kind === "boundary"
)!;
const boundary = boundaryFeature.action as BoundaryAction;
const promptFeature = WHATS_NEW_FEATURES.find(
  (f) => f.action?.kind === "prompt"
)!;
const prompt = promptFeature.action as PromptAction;
const linkFeature = WHATS_NEW_FEATURES.find((f) => f.action?.kind === "link")!;
const link = linkFeature.action as LinkAction;

const panel = (props: ComponentProps<typeof WhatsNewModal> = {}) => (
  <ChakraProvider value={system}>
    <WhatsNewModal {...props} />
  </ChakraProvider>
);

function renderPanel(props?: ComponentProps<typeof WhatsNewModal>) {
  return render(panel(props));
}

async function openPanel(pathname = "/app") {
  router.pathname = pathname;
  renderPanel();
  await act(async () => openWhatsNew());
}

async function click(el: Element) {
  await act(async () => {
    fireEvent.click(el);
  });
}

/** Expands the feature's row unless it is already open, then clicks its button. */
async function runAction(feature: WhatsNewFeature) {
  const { label } = feature.action!;
  if (!screen.queryByRole("button", { name: label })) {
    // The row's name leads with its step number.
    await click(
      screen.getByRole("button", {
        name: (name) => name.endsWith(feature.title),
      })
    );
  }
  await click(screen.getByRole("button", { name: label }));
}

const panelOpen = () =>
  screen.queryByRole("button", { name: "Close what's new" }) !== null;

/**
 * A stand-in for a loaded map's ref. Only its identity and whether its
 * container is on the page matter here: the store keeps a map's ref after
 * the map unmounts, and the container leaves the page with it.
 */
function loadedMap({ onPage }: { onPage: boolean }): MapRef {
  const container = document.createElement("div");
  if (onPage) document.body.append(container);
  return {
    getMap: () => ({ getContainer: () => container }),
  } as unknown as MapRef;
}

const firstMap = loadedMap({ onPage: true });
const nextMap = loadedMap({ onPage: true });
// Left in the store by a map that has since unmounted.
const unmountedMap = loadedMap({ onPage: false });

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

const opacityOf = (id: string) =>
  useMapStore.getState().layers.find((l) => l.id === id)?.opacity;

// No hold here, as on the pages outside the chat layout.
describe("WhatsNewModal opening by itself", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/app");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  it("opens while the updates are unread", () => {
    renderPanel();

    expect(panelOpen()).toBe(true);
  });

  it("stays closed once the updates are read", () => {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, "true");

    renderPanel();

    expect(panelOpen()).toBe(false);
  });

  it("stays closed when storage is blocked", () => {
    // happy-dom's localStorage is a Proxy: a spy on it never restores.
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      removeItem: () => {},
    });

    renderPanel();

    expect(panelOpen()).toBe(false);
  });

  it("waits for a visit without a ?prompt= question", () => {
    window.history.replaceState({}, "", "/app?prompt=Tree+cover+loss+in+Peru");

    renderPanel();

    expect(panelOpen()).toBe(false);
    expect(isWhatsNewUnread()).toBe(true);
  });

  it("opens again when remounted before it is closed", () => {
    renderPanel();
    cleanup();

    renderPanel();

    expect(panelOpen()).toBe(true);
  });

  it.each([["Close what's new"], ["Got it! Let's explore!"]])(
    "marks the updates as read when closed with %s",
    async (name) => {
      renderPanel();

      await click(button(name));

      expect(panelOpen()).toBe(false);
      expect(isWhatsNewUnread()).toBe(false);
      cleanup();
      renderPanel();
      expect(panelOpen()).toBe(false);
    }
  );
});

describe("WhatsNewModal held back by its parent", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/app");
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("stays closed, and the updates unread, while the hold applies", () => {
    renderPanel({ holdAutoOpen: () => true });

    expect(panelOpen()).toBe(false);
    expect(isWhatsNewUnread()).toBe(true);
  });

  it("opens when the hold does not apply", () => {
    renderPanel({ holdAutoOpen: () => false });

    expect(panelOpen()).toBe(true);
  });

  it("asks the hold as it mounts, so one lifted later waits for the next mount", () => {
    let held = true;
    const hold = () => held;
    const { rerender } = renderPanel({ holdAutoOpen: hold });
    expect(panelOpen()).toBe(false);

    // The hold lifts in this visit, and the parent renders again.
    held = false;
    rerender(panel({ holdAutoOpen: () => held }));
    expect(panelOpen()).toBe(false);
    expect(isWhatsNewUnread()).toBe(true);

    // A later visit.
    cleanup();
    renderPanel({ holdAutoOpen: hold });
    expect(panelOpen()).toBe(true);
  });
});

describe("WhatsNewModal actions", () => {
  const flyToBounds = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useChatStore.setState({ currentThreadId: null, isLoading: false });
    useAuthStore.setState({ usedPrompts: 0, totalPrompts: 10 });
    useMapStore.setState({
      mapRef: firstMap,
      selectAreaLayer: "GADM",
      flyToBounds,
      layers: [
        {
          id: "tcl",
          name: "Tree cover loss",
          type: "raster",
          visible: true,
          opacity: 1,
          datasetId: DATASET_IDS.treeCoverLoss,
        },
        {
          id: "tcl-context",
          name: "Primary forest",
          type: "raster",
          visible: true,
          opacity: 1,
          datasetId: DATASET_IDS.treeCoverLoss,
          parentLayerId: "tcl",
        },
      ],
    });
    useSidebarStore.setState({
      areasPanelOpen: false,
      areasPanelFilter: "mine",
    });
  });

  it("shows the boundary over faded tree cover loss, framed, on the map", async () => {
    await openPanel("/app/threads/t1");

    await runAction(boundaryFeature);

    expect(useSidebarStore.getState()).toMatchObject({
      areasPanelOpen: true,
      areasPanelFilter: "boundaries",
    });
    expect(useMapStore.getState().selectAreaLayer).toBe(boundary.layerId);
    expect(opacityOf("tcl")).toBe(0.3);
    expect(opacityOf("tcl-context")).toBe(1);
    expect(flyToBounds).toHaveBeenCalledWith(boundary.bounds);
    expect(router.push).not.toHaveBeenCalled();
    expect(panelOpen()).toBe(false);
  });

  it("returns to the live thread's map and waits for it to load", async () => {
    useChatStore.setState({ currentThreadId: "t1" });
    await openPanel("/dashboards");

    await runAction(boundaryFeature);

    expect(router.push).toHaveBeenCalledWith("/app/threads/t1");
    expect(useSidebarStore.getState().areasPanelFilter).toBe("boundaries");
    expect(useMapStore.getState().selectAreaLayer).toBe("GADM");
    expect(flyToBounds).not.toHaveBeenCalled();

    act(() => useMapStore.setState({ mapRef: nextMap }));

    expect(useMapStore.getState().selectAreaLayer).toBe(boundary.layerId);
    expect(opacityOf("tcl")).toBe(0.3);
    expect(flyToBounds).toHaveBeenCalledWith(boundary.bounds);
  });

  it("opens a new chat's map when there is no thread", async () => {
    await openPanel("/dashboards");

    await runAction(boundaryFeature);

    expect(router.push).toHaveBeenCalledWith("/app");
  });

  it("waits for the map on the map route before it has loaded", async () => {
    useMapStore.setState({ mapRef: null });
    await openPanel("/app");

    await runAction(boundaryFeature);

    expect(flyToBounds).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();

    act(() => useMapStore.setState({ mapRef: firstMap }));

    expect(flyToBounds).toHaveBeenCalledWith(boundary.bounds);
  });

  it("waits for the new map on returning to the map while it loads", async () => {
    useMapStore.setState({ mapRef: unmountedMap });
    await openPanel("/app");

    await runAction(boundaryFeature);

    expect(flyToBounds).not.toHaveBeenCalled();
    expect(useMapStore.getState().selectAreaLayer).toBe("GADM");

    act(() => useMapStore.setState({ mapRef: nextMap }));

    expect(useMapStore.getState().selectAreaLayer).toBe(boundary.layerId);
    expect(flyToBounds).toHaveBeenCalledWith(boundary.bounds);
  });

  it("keeps waiting for the new map when clicked again before it loads", async () => {
    useMapStore.setState({ mapRef: unmountedMap });
    await openPanel("/dashboards");
    await runAction(boundaryFeature);
    // The first click went to the map, whose new map is still loading.
    router.pathname = "/app";
    await act(async () => openWhatsNew());
    await runAction(boundaryFeature);

    expect(flyToBounds).not.toHaveBeenCalled();

    act(() => useMapStore.setState({ mapRef: nextMap }));

    expect(flyToBounds).toHaveBeenCalledTimes(1);
  });

  it("asks the assistant in a new chat", async () => {
    await openPanel("/app/threads/t1");

    await runAction(promptFeature);

    expect(router.push).toHaveBeenCalledTimes(1);
    const url = new URL(router.push.mock.calls[0][0], "http://localhost");
    expect(url.pathname).toBe("/app");
    expect(url.searchParams.get("prompt")).toBe(prompt.prompt);
    expect(panelOpen()).toBe(false);
  });

  it.each([
    [
      "a response is streaming",
      () => useChatStore.setState({ isLoading: true }),
    ],
    [
      "the user is out of prompts",
      () => useAuthStore.setState({ usedPrompts: 10, totalPrompts: 10 }),
    ],
  ])("disables the prompt button while %s", async (_, setUp) => {
    setUp();
    await openPanel("/app");

    await runAction(promptFeature);

    expect(button(prompt.label).disabled).toBe(true);
    expect(router.push).not.toHaveBeenCalled();
    expect(panelOpen()).toBe(true);
  });

  it("keeps the other buttons enabled while a response is streaming", async () => {
    useChatStore.setState({ isLoading: true });
    await openPanel("/app");

    await runAction(linkFeature);

    expect(router.push).toHaveBeenCalledWith(link.href);
  });

  it("opens a link action's page", async () => {
    await openPanel("/app/threads/t1");

    await runAction(linkFeature);

    expect(router.push).toHaveBeenCalledWith(link.href);
    expect(panelOpen()).toBe(false);
  });
});
