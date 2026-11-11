import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({
  apiFetch: vi.fn(),
}));

// The store's transitive imports reach the Chakra toaster (.tsx) which node
// can't transform. Stub at the module boundary — these tests don't touch
// thread/network actions.
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import useSidebarStore from "../sidebarStore";

describe("sidebarStore — catalog column panels", () => {
  beforeEach(() => {
    useSidebarStore.setState({
      dataCatalogOpen: false,
      areasPanelOpen: false,
      insightsPanelOpen: false,
    });
  });

  it("opening data catalog closes the areas panel", () => {
    useSidebarStore.getState().setAreasPanelOpen(true);
    useSidebarStore.getState().setDataCatalogOpen(true);

    const state = useSidebarStore.getState();
    expect(state.dataCatalogOpen).toBe(true);
    expect(state.areasPanelOpen).toBe(false);
  });

  it("opening areas panel closes data catalog", () => {
    useSidebarStore.getState().setDataCatalogOpen(true);
    useSidebarStore.getState().setAreasPanelOpen(true);

    const state = useSidebarStore.getState();
    expect(state.areasPanelOpen).toBe(true);
    expect(state.dataCatalogOpen).toBe(false);
  });

  it("toggling data catalog on closes areas panel", () => {
    useSidebarStore.getState().setAreasPanelOpen(true);
    useSidebarStore.getState().toggleDataCatalog();

    const state = useSidebarStore.getState();
    expect(state.dataCatalogOpen).toBe(true);
    expect(state.areasPanelOpen).toBe(false);
  });

  it("toggling areas panel on closes data catalog", () => {
    useSidebarStore.getState().setDataCatalogOpen(true);
    useSidebarStore.getState().toggleAreasPanel();

    const state = useSidebarStore.getState();
    expect(state.areasPanelOpen).toBe(true);
    expect(state.dataCatalogOpen).toBe(false);
  });

  it("toggling a panel off when no other panel is open leaves both closed", () => {
    useSidebarStore.getState().setAreasPanelOpen(true);
    useSidebarStore.getState().toggleAreasPanel();

    const state = useSidebarStore.getState();
    expect(state.areasPanelOpen).toBe(false);
    expect(state.dataCatalogOpen).toBe(false);
  });

  it("setDataCatalogOpen(false) does not reopen the areas panel", () => {
    useSidebarStore.setState({ dataCatalogOpen: true, areasPanelOpen: false });
    useSidebarStore.getState().setDataCatalogOpen(false);

    const state = useSidebarStore.getState();
    expect(state.dataCatalogOpen).toBe(false);
    expect(state.areasPanelOpen).toBe(false);
  });

  it("opening the insights panel closes data catalog and areas", () => {
    useSidebarStore.getState().setDataCatalogOpen(true);
    useSidebarStore.getState().setAreasPanelOpen(true);
    useSidebarStore.getState().setInsightsPanelOpen(true);

    const state = useSidebarStore.getState();
    expect(state.insightsPanelOpen).toBe(true);
    expect(state.dataCatalogOpen).toBe(false);
    expect(state.areasPanelOpen).toBe(false);
  });

  it("opens the areas panel on a given tab, closing its siblings", () => {
    useSidebarStore.getState().setInsightsPanelOpen(true);
    useSidebarStore.getState().openAreasPanel("mine");

    const state = useSidebarStore.getState();
    expect(state.areasPanelOpen).toBe(true);
    expect(state.areasPanelFilter).toBe("mine");
    expect(state.insightsPanelOpen).toBe(false);
    expect(state.dataCatalogOpen).toBe(false);
  });

  it("keeps the catalogue category, defaulting to all", () => {
    expect(useSidebarStore.getState().catalogCategory).toBe("all");
    useSidebarStore.getState().setCatalogCategory("wildfires");
    expect(useSidebarStore.getState().catalogCategory).toBe("wildfires");
  });

  it("opening a sibling panel closes the insights panel", () => {
    useSidebarStore.getState().setInsightsPanelOpen(true);
    useSidebarStore.getState().toggleAreasPanel();

    const state = useSidebarStore.getState();
    expect(state.areasPanelOpen).toBe(true);
    expect(state.insightsPanelOpen).toBe(false);
  });
});

describe("sidebarStore — chat panel view", () => {
  beforeEach(() => {
    useSidebarStore.setState({
      isChatFullSize: false,
      isChatCollapsed: false,
      chatHistoryOpen: false,
    });
  });

  it("collapsing from full-size lands on the collapsed compact panel", () => {
    useSidebarStore.getState().setChatFullSize(true);
    useSidebarStore.getState().setChatCollapsed(true);

    const state = useSidebarStore.getState();
    expect(state.isChatFullSize).toBe(false);
    expect(state.isChatCollapsed).toBe(true);
  });

  it("switching to full-size expands a collapsed panel", () => {
    useSidebarStore.getState().setChatCollapsed(true);
    useSidebarStore.getState().setChatFullSize(true);

    const state = useSidebarStore.getState();
    expect(state.isChatFullSize).toBe(true);
    expect(state.isChatCollapsed).toBe(false);
  });

  it("opening the history expands a collapsed panel", () => {
    useSidebarStore.getState().setChatCollapsed(true);
    useSidebarStore.getState().setChatHistoryOpen(true);

    const state = useSidebarStore.getState();
    expect(state.chatHistoryOpen).toBe(true);
    expect(state.isChatCollapsed).toBe(false);
  });

  it("closing the history leaves the panel's size and collapse alone", () => {
    useSidebarStore.setState({ isChatFullSize: true, chatHistoryOpen: true });
    useSidebarStore.getState().setChatHistoryOpen(false);

    const state = useSidebarStore.getState();
    expect(state.chatHistoryOpen).toBe(false);
    expect(state.isChatFullSize).toBe(true);
  });
});
