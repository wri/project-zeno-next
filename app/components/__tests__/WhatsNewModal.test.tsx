// @vitest-environment happy-dom
/**
 * The What's new panel opens by itself while its updates are unread (except
 * on a ?prompt= visit, or when storage is blocked), and closing it marks them
 * as read.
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
import type { MapRef } from "react-map-gl/maplibre";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/src/shared/lib/i18n";
import system from "@/src/shared/ui/theme";
import { TREE_COVER_LOSS_DATASET_ID } from "@/app/constants/datasets";
import {
  WHATS_NEW_STORAGE_KEY,
  isWhatsNewUnread,
  openWhatsNew,
} from "@/app/hooks/useWhatsNew";
import useAuthStore from "@/app/store/authStore";
import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import useSidebarStore from "@/app/store/sidebarStore";
import { writeProgress } from "@/src/features/onboarding/lib/progress-storage";
import { EMPTY_PROGRESS } from "@/src/features/onboarding/model/onboarding-progress";
import useOnboardingStore from "@/src/features/onboarding/model/onboarding-store";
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

function renderPanel() {
  render(
    <ChakraProvider value={system}>
      <WhatsNewModal />
    </ChakraProvider>
  );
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

describe("WhatsNewModal opening by itself", () => {
  beforeEach(() => {
    localStorage.clear();
    // The tour was done before, so it does not hold What's new back here.
    writeProgress(localStorage, {
      ...EMPTY_PROGRESS,
      tourOutcome: "completed",
    });
    useOnboardingStore.setState({
      tour: null,
      progress: EMPTY_PROGRESS,
      hydrated: false,
      tourAbandoned: false,
    });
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

describe("WhatsNewModal on a visit that runs the first-run tour", () => {
  // The tour and What's new share one rule (`firstRunTourStarts`): the
  // English UI, a new conversation, the desktop layout, no outcome yet.
  const onDesktop = (matches: boolean) =>
    vi
      .spyOn(window, "matchMedia")
      .mockReturnValue({ matches } as MediaQueryList);
  /** A new page: the tour has not loaded stored progress yet. */
  const newPage = (url: string) => {
    useOnboardingStore.setState({
      tour: null,
      progress: EMPTY_PROGRESS,
      hydrated: false,
      tourAbandoned: false,
    });
    window.history.replaceState({}, "", url);
  };
  const storeOutcome = (tourOutcome: "completed" | "skipped") =>
    writeProgress(localStorage, { ...EMPTY_PROGRESS, tourOutcome });

  beforeEach(() => {
    localStorage.clear();
    useChatStore.setState({ currentThreadId: null });
    onDesktop(true);
    newPage("/app");
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await i18n.changeLanguage("en");
    window.history.replaceState({}, "", "/");
  });

  it("waits during the tour and after it, and opens on a later visit", () => {
    renderPanel();
    expect(panelOpen()).toBe(false);

    // The tour loads progress, then ends in this visit and saves its outcome.
    act(() => {
      const onboarding = useOnboardingStore.getState();
      onboarding.hydrate(EMPTY_PROGRESS);
      onboarding.recordTourOutcome("completed");
    });
    storeOutcome("completed");
    expect(panelOpen()).toBe(false);
    expect(isWhatsNewUnread()).toBe(true);

    cleanup();
    newPage("/app");
    renderPanel();
    expect(panelOpen()).toBe(true);
  });

  it("waits on a visit from the Take the tour link", () => {
    storeOutcome("skipped");
    newPage("/app?tour=1");
    renderPanel();
    expect(panelOpen()).toBe(false);
  });

  it.each([
    ["the UI is not English", "/app", () => void i18n.changeLanguage("es")],
    ["on the mobile layout, which has no tour", "/app", () => onDesktop(false)],
    ["the tour was finished before", "/app", () => storeOutcome("completed")],
    ["the tour was skipped before", "/app", () => storeOutcome("skipped")],
  ])("opens as before when %s", (_, url, arrange) => {
    arrange();
    newPage(url);
    renderPanel();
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
          datasetId: TREE_COVER_LOSS_DATASET_ID,
        },
        {
          id: "tcl-context",
          name: "Primary forest",
          type: "raster",
          visible: true,
          opacity: 1,
          datasetId: TREE_COVER_LOSS_DATASET_ID,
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
