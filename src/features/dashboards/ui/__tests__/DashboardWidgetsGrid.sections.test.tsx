// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

const updateWidget = vi
  .fn<
    (dashboardId: string, widgetId: string, patch: unknown) => Promise<void>
  >()
  .mockResolvedValue(undefined);
const listAnalysisTemplates = vi.fn().mockResolvedValue([
  {
    name: "nrt-monitoring",
    label: "Near-real-time monitoring",
    args_schema: {},
    widgets: ["chart", "layer", "imagery"],
  },
  {
    name: "land-cover-change",
    label: "Land cover change",
    args_schema: {},
    widgets: ["chart"],
  },
]);
const updateSection = vi
  .fn<
    (dashboardId: string, sectionId: string, patch: unknown) => Promise<void>
  >()
  .mockResolvedValue(undefined);
const deleteSection = vi
  .fn<
    (
      dashboardId: string,
      sectionId: string,
      deleteWidgets: boolean
    ) => Promise<void>
  >()
  .mockResolvedValue(undefined);
vi.mock("../../api/dashboards", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/dashboards")>()),
  deleteSection: (
    dashboardId: string,
    sectionId: string,
    deleteWidgets: boolean
  ) => deleteSection(dashboardId, sectionId, deleteWidgets),
  updateWidget: (dashboardId: string, widgetId: string, patch: unknown) =>
    updateWidget(dashboardId, widgetId, patch),
  updateSection: (dashboardId: string, sectionId: string, patch: unknown) =>
    updateSection(dashboardId, sectionId, patch),
  listAnalysisTemplates: () => listAnalysisTemplates(),
}));

import { toaster } from "@/src/shared/ui/toaster";
import DashboardWidgetsGrid from "../DashboardWidgetsGrid";
import type {
  Dashboard,
  DashboardSection,
  DashboardWidget,
} from "../../api/schemas";
import { useAuthStore } from "@/src/entities/session";

const note = (
  id: string,
  text: string,
  position: number,
  sectionId: string | null = null
): DashboardWidget => ({
  id,
  position,
  widget_type: "text",
  insight_id: null,
  section_id: sectionId,
  config: { text },
  created_at: "2026-09-01T00:00:00Z",
  insight: null,
});

const section = (
  id: string,
  title: string,
  position: number,
  description: string | null = null
): DashboardSection => ({
  id,
  title,
  description,
  position,
  template: null,
  created_at: "2026-09-01T00:00:00Z",
});

const dashboard = (
  sections: DashboardSection[],
  widgets: DashboardWidget[]
): Dashboard => ({
  id: "d1",
  user_id: "u1",
  name: "Brazil",
  description: null,
  is_public: false,
  eligible_for_subscription: false,
  created_at: "2026-09-01T00:00:00Z",
  updated_at: "2026-09-01T00:00:00Z",
  aois: [],
  sections,
  widgets,
});

const renderGrid = (d: Dashboard, { print = false } = {}) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ChakraProvider value={defaultSystem}>
        <DashboardWidgetsGrid dashboard={d} print={print} />
      </ChakraProvider>
    </QueryClientProvider>
  );

describe("DashboardWidgetsGrid sections", () => {
  beforeEach(() => {
    updateWidget.mockClear();
    updateSection.mockClear();
    deleteSection.mockClear();
    vi.mocked(toaster.create).mockClear();
    useAuthStore.setState({ userId: "u1" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A dashboard with one section built from `name`, and one made by hand. */
  const templated = (name: string) =>
    dashboard(
      [
        {
          ...section("s1", "Recent disturbance alerts", 0),
          template: {
            name,
            args: { days: 14 },
            start_date: "2026-09-11",
            end_date: "2026-09-25",
            built_at: "2026-09-25T10:00:00Z",
          },
        },
        section("s2", "Hand-made", 1),
      ],
      []
    );

  it("bands a template-built section with a banner naming the template", () => {
    listAnalysisTemplates.mockClear();
    renderGrid(templated("nrt-monitoring"));

    // A template the cards know reads from the catalog, in the app's
    // language, without asking the registry.
    expect(screen.getByText("Near real-time monitoring")).toBeTruthy();
    expect(screen.getAllByText(/Analysis template:/)).toHaveLength(1);
    expect(listAnalysisTemplates).not.toHaveBeenCalled();
  });

  it("names a template the cards don't know from the registry", async () => {
    renderGrid(templated("land-cover-change"));

    // The raw name stands in until the registry's label arrives.
    expect(await screen.findByText("Land cover change")).toBeTruthy();
  });

  it("does not fetch the template registry when no section is templated", () => {
    listAnalysisTemplates.mockClear();
    renderGrid(dashboard([section("s1", "Hand-made", 0)], []));
    expect(screen.queryByText(/Analysis template:/)).toBeNull();
    expect(listAnalysisTemplates).not.toHaveBeenCalled();
  });

  it("groups widgets under their section headings, ungrouped content first", () => {
    // Both containers number their widgets from 0 — the flat array's positions
    // collide, so only the grouping puts these in a defensible reading order.
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0, "What is driving forest loss.")],
        [
          note("t1", "Top note", 0),
          note("w1", "Grouped first", 0, "s1"),
          note("w2", "Grouped second", 1, "s1"),
        ]
      )
    );

    expect(screen.getByRole("heading", { name: "Deforestation" })).toBeTruthy();
    expect(screen.getByText("What is driving forest loss.")).toBeTruthy();

    const order = ["Top note", "Grouped first", "Grouped second"].map((text) =>
      screen.getByText(text)
    );
    expect(
      order[0].compareDocumentPosition(order[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      order[1].compareDocumentPosition(order[2]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("prints each section expanded and leaves an owner's empty ones out", () => {
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0), section("s2", "Fires", 1)],
        [note("w1", "Grouped note", 0, "s1")]
      ),
      { print: true }
    );

    expect(screen.getByRole("heading", { name: "Deforestation" })).toBeTruthy();
    expect(screen.getByText("Grouped note")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Fires" })).toBeNull();
    expect(screen.queryByLabelText(/collapse section/i)).toBeNull();
    expect(screen.queryByLabelText(/reposition section/i)).toBeNull();
    expect(screen.queryByLabelText("Rename section")).toBeNull();
    expect(screen.queryByLabelText("Delete section")).toBeNull();
    expect(screen.queryByLabelText("Edit note")).toBeNull();
  });

  it("shows an owner the section the agent just created and has not filled", () => {
    renderGrid(
      dashboard([section("s1", "Fires", 0)], [note("t1", "Top note", 0)])
    );

    expect(screen.getByRole("heading", { name: "Fires" })).toBeTruthy();
    expect(screen.getByText("Nothing in this section yet.")).toBeTruthy();
  });

  it("hides an empty section from someone else's dashboard", () => {
    useAuthStore.setState({ userId: "someone-else" });
    renderGrid(
      dashboard([section("s1", "Fires", 0)], [note("t1", "Top note", 0)])
    );

    expect(screen.queryByRole("heading", { name: "Fires" })).toBeNull();
    expect(screen.queryByText("Nothing in this section yet.")).toBeNull();
  });

  // Drag-and-drop hit-tests against laid-out boxes, which happy-dom does not
  // compute — so the two containers and their four notes get the geometry the
  // browser would give them: one full-width note per row, stacked.
  const twoContainerLayout = () => {
    const boxes: Record<string, [number, number, number, number]> = {
      // [left, top, right, bottom]
      "zone:": [0, 0, 1000, 200],
      "widget:t1": [0, 0, 1000, 100],
      "widget:t2": [0, 100, 1000, 200],
      "zone:s1": [0, 200, 1000, 400],
      "widget:w1": [0, 200, 1000, 300],
      "widget:w2": [0, 300, 1000, 400],
    };
    return vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        const zone = this.getAttribute("data-drop-zone");
        const widget = this.getAttribute("data-widget-id");
        const box = (zone !== null ? boxes[`zone:${zone}`] : undefined) ??
          (widget ? boxes[`widget:${widget}`] : undefined) ?? [0, 0, 0, 0];
        const [left, top, right, bottom] = box;
        return {
          left,
          top,
          right,
          bottom,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
          toJSON: () => ({}),
        } as DOMRect;
      });
  };

  const dragTo = (widgetId: string, x: number, y: number) => {
    const item = document.querySelector<HTMLElement>(
      `[data-widget-id="${widgetId}"]`
    )!;
    fireEvent.pointerDown(within(item).getByLabelText("Drag to reposition"), {
      button: 0,
    });
    fireEvent.pointerMove(document, { clientX: x, clientY: y });
    fireEvent.pointerUp(document);
  };

  const fourNotes = () =>
    dashboard(
      [section("s1", "Deforestation", 0)],
      [
        note("t1", "Top note", 0),
        note("t2", "Second top note", 1),
        note("w1", "Grouped first", 0, "s1"),
        note("w2", "Grouped second", 1, "s1"),
      ]
    );

  // Widget `position` is an index within its own container, so a drag inside a
  // section must renumber that section from 0 and leave the ungrouped list
  // alone. Numbering across the whole flat array would write positions that
  // collide with the top level's.
  it("renumbers only the section a drag happened in", async () => {
    twoContainerLayout();
    renderGrid(fourNotes());

    // Drag the section's second note onto the top half of its first.
    dragTo("w2", 500, 210);

    // Both of the section's widgets get container-local indices; neither
    // top-level widget is touched, and neither changes section.
    await waitFor(() =>
      expect(updateWidget.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["w2", { id: "w2", position: 0 }],
        ["w1", { id: "w1", position: 1 }],
      ])
    );
  });

  // Ending the drag before the data moves would paint the old order for a
  // frame, then jump. So the slot holds the landing spot, and the card stays
  // out of the layout, until the dashboard reflects the drop.
  it("keeps the drop slot until the dashboard reflects the move", async () => {
    twoContainerLayout();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const tree = (d: Dashboard) => (
      <QueryClientProvider client={queryClient}>
        <ChakraProvider value={defaultSystem}>
          <DashboardWidgetsGrid dashboard={d} />
        </ChakraProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(tree(fourNotes()));

    dragTo("w2", 500, 210);
    await waitFor(() => expect(updateWidget).toHaveBeenCalled());
    expect(screen.getByTestId("widget-drop-slot")).toBeTruthy();

    rerender(
      tree(
        dashboard(
          [section("s1", "Deforestation", 0)],
          [
            note("t1", "Top note", 0),
            note("t2", "Second top note", 1),
            note("w2", "Grouped second", 0, "s1"),
            note("w1", "Grouped first", 1, "s1"),
          ]
        )
      )
    );
    expect(screen.queryByTestId("widget-drop-slot")).toBeNull();
  });

  // The move the prototype's cross-container drag performs: the widget's own
  // patch carries the grouping, and both containers renumber from 0.
  it("moves a widget into a section it was dropped on", async () => {
    twoContainerLayout();
    renderGrid(fourNotes());

    // Drop the first top-level note past the end of the section's last card.
    dragTo("t1", 500, 390);

    await waitFor(() =>
      expect(updateWidget.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["t1", { id: "t1", position: 2, section_id: "s1" }],
        ["t2", { id: "t2", position: 0 }],
      ])
    );
  });

  // An explicit null is the PATCH's "back to the ungrouped top level" — never
  // an omitted key, which would leave the widget in its section.
  it("ungroups a widget dropped on the top-level panel", async () => {
    twoContainerLayout();
    renderGrid(fourNotes());

    dragTo("w1", 500, 10);

    await waitFor(() =>
      expect(updateWidget.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["w1", { id: "w1", position: 0, section_id: null }],
        ["t1", { id: "t1", position: 1 }],
        ["t2", { id: "t2", position: 2 }],
        ["w2", { id: "w2", position: 0 }],
      ])
    );
  });

  // A panel is taller than the cards it holds, so a drop in its bottom padding
  // sits below every row. That must append, not fold back to the first row.
  it("appends a widget dropped below every card in a panel", async () => {
    // The section's zone runs to 440; its two full-width cards end at 400.
    const boxes: Record<string, [number, number, number, number]> = {
      "zone:": [0, 0, 1000, 200],
      "widget:t1": [0, 0, 1000, 100],
      "widget:t2": [0, 100, 1000, 200],
      "zone:s1": [0, 200, 1000, 440],
      "widget:w1": [0, 200, 1000, 300],
      "widget:w2": [0, 300, 1000, 400],
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const zone = this.getAttribute("data-drop-zone");
        const widget = this.getAttribute("data-widget-id");
        const [left, top, right, bottom] = (zone !== null
          ? boxes[`zone:${zone}`]
          : widget
            ? boxes[`widget:${widget}`]
            : undefined) ?? [0, 0, 0, 0];
        return {
          left,
          top,
          right,
          bottom,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
          toJSON: () => ({}),
        } as DOMRect;
      }
    );
    renderGrid(fourNotes());

    // Into the panel's padding, below both of its cards.
    dragTo("t1", 500, 420);

    await waitFor(() =>
      expect(updateWidget.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["t1", { id: "t1", position: 2, section_id: "s1" }],
        ["t2", { id: "t2", position: 0 }],
      ])
    );
  });

  // Sections drag as a stack: the panels' column is the zone, each panel an
  // item, and a drop writes each moved section's new position.
  it("reorders sections by dragging one above another", async () => {
    const boxes: Record<string, [number, number, number, number]> = {
      "zone:sections": [0, 0, 1000, 400],
      "section:s1": [0, 0, 1000, 200],
      "section:s2": [0, 200, 1000, 400],
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const zone = this.getAttribute("data-section-zone");
        const id = this.getAttribute("data-section-id");
        const [left, top, right, bottom] = (zone !== null
          ? boxes[`zone:${zone}`]
          : id
            ? boxes[`section:${id}`]
            : undefined) ?? [0, 0, 0, 0];
        return {
          left,
          top,
          right,
          bottom,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
          toJSON: () => ({}),
        } as DOMRect;
      }
    );
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0), section("s2", "Fires", 1)],
        [note("w1", "Grouped first", 0, "s1"), note("w2", "Fire note", 0, "s2")]
      )
    );

    const s2 = document.querySelector<HTMLElement>('[data-section-id="s2"]')!;
    fireEvent.pointerDown(within(s2).getByLabelText(/Reposition section/), {
      button: 0,
    });
    // Onto the top half of the first section.
    fireEvent.pointerMove(document, { clientX: 500, clientY: 10 });
    expect(screen.getByTestId("section-drop-slot")).toBeTruthy();
    // The lifted panel follows the pointer through its own transform, which
    // must be gone once it is back in the layout.
    expect(s2.style.transform).toContain("translate3d");
    fireEvent.pointerUp(document);
    expect(s2.style.transform).toBe("");

    await waitFor(() =>
      expect(updateSection.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["s2", { position: 0 }],
        ["s1", { position: 1 }],
      ])
    );
    expect(updateWidget).not.toHaveBeenCalled();
  });

  // The drag needs a pointer, so the handle's arrow keys are the only route to
  // a reorder for keyboard and switch users.
  it("reorders sections with the arrow keys on the handle", async () => {
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0), section("s2", "Fires", 1)],
        [note("w1", "Grouped first", 0, "s1"), note("w2", "Fire note", 0, "s2")]
      )
    );

    const s2 = document.querySelector<HTMLElement>('[data-section-id="s2"]')!;
    const handle = within(s2).getByLabelText(/Reposition section/);
    fireEvent.keyDown(handle, { key: "ArrowUp" });

    await waitFor(() =>
      expect(updateSection.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ["s2", { position: 0 }],
        ["s1", { position: 1 }],
      ])
    );

    // At the top of the list there is nowhere further to go, and nothing is
    // written.
    updateSection.mockClear();
    const s1 = document.querySelector<HTMLElement>('[data-section-id="s1"]')!;
    fireEvent.keyDown(within(s1).getByLabelText(/Reposition section/), {
      key: "ArrowUp",
    });
    expect(updateSection).not.toHaveBeenCalled();
  });

  // A gesture the browser aborts (touch scrolling taking over) is not a drop.
  it("writes nothing when a section drag is cancelled", async () => {
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0), section("s2", "Fires", 1)],
        [note("w1", "Grouped first", 0, "s1"), note("w2", "Fire note", 0, "s2")]
      )
    );

    const s2 = document.querySelector<HTMLElement>('[data-section-id="s2"]')!;
    fireEvent.pointerDown(within(s2).getByLabelText(/Reposition section/), {
      button: 0,
    });
    fireEvent.pointerMove(document, { clientX: 500, clientY: 10 });
    fireEvent.pointerCancel(document);

    await waitFor(() =>
      expect(screen.queryByTestId("section-drop-slot")).toBeNull()
    );
    expect(updateSection).not.toHaveBeenCalled();
    expect(s2.style.transform).toBe("");
  });

  it("collapses a section to its heading and back", async () => {
    renderGrid(
      dashboard(
        [section("s1", "Deforestation", 0)],
        [note("w1", "Grouped first", 0, "s1")]
      )
    );

    expect(screen.getByText("Grouped first")).toBeTruthy();

    const toggle = screen.getByRole("button", { name: "Collapse section" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);

    // The heading stays; the widgets go.
    expect(screen.getByRole("heading", { name: "Deforestation" })).toBeTruthy();
    const expand = screen.getByRole("button", { name: "Expand section" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    expect(
      screen.queryByText("Grouped first")?.closest("[hidden]")
    ).toBeTruthy();

    fireEvent.click(expand);
    expect(
      screen.queryByText("Grouped first")?.closest("[hidden]")
    ).toBeFalsy();
  });

  it("renders no headings for a dashboard that has no sections", () => {
    renderGrid(dashboard([], [note("t1", "Top note", 0)]));

    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Top note")).toBeTruthy();
  });

  describe("rename and delete", () => {
    const withSections = () =>
      dashboard(
        [section("s1", "Fires", 0), section("s2", "Empty", 1)],
        [note("t1", "Top note", 0), note("f1", "In fires", 0, "s1")]
      );
    const inSection = (title: string) =>
      within(
        screen
          .getByRole("heading", { name: title })
          .closest("[data-section-id]") as HTMLElement
      );

    it("renames a section inline on Enter", async () => {
      renderGrid(withSections());

      fireEvent.click(
        inSection("Fires").getByRole("button", { name: "Rename section" })
      );
      const input = screen.getByRole("textbox", { name: "Section title" });
      fireEvent.change(input, { target: { value: "  Wildfires " } });
      fireEvent.keyDown(input, { key: "Enter" });

      await waitFor(() =>
        expect(updateSection).toHaveBeenCalledWith("d1", "s1", {
          title: "Wildfires",
        })
      );
    });

    it("writes nothing on Escape, a blank title or an unchanged one", () => {
      renderGrid(withSections());
      const rename = () =>
        fireEvent.click(
          inSection("Fires").getByRole("button", { name: "Rename section" })
        );
      const input = () =>
        screen.getByRole("textbox", { name: "Section title" });

      rename();
      fireEvent.change(input(), { target: { value: "Wildfires" } });
      fireEvent.keyDown(input(), { key: "Escape" });
      rename();
      fireEvent.change(input(), { target: { value: "   " } });
      fireEvent.keyDown(input(), { key: "Enter" });
      rename();
      fireEvent.keyDown(input(), { key: "Enter" });

      expect(updateSection).not.toHaveBeenCalled();
      expect(screen.getByRole("heading", { name: "Fires" })).toBeTruthy();
    });

    it("deletes an empty section without asking", async () => {
      renderGrid(withSections());

      fireEvent.click(
        inSection("Empty").getByRole("button", { name: "Delete section" })
      );

      await waitFor(() =>
        expect(deleteSection).toHaveBeenCalledWith("d1", "s2", false)
      );
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    it("asks whether a section's modules go with it", async () => {
      renderGrid(withSections());
      const openDialog = () =>
        fireEvent.click(
          inSection("Fires").getByRole("button", { name: "Delete section" })
        );

      openDialog();
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog.textContent).toContain("holds 1 module");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Keep modules" })
      );
      await waitFor(() =>
        expect(deleteSection).toHaveBeenLastCalledWith("d1", "s1", false)
      );

      openDialog();
      fireEvent.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Delete section and modules",
        })
      );
      await waitFor(() =>
        expect(deleteSection).toHaveBeenLastCalledWith("d1", "s1", true)
      );
    });

    it("toasts when the delete fails", async () => {
      deleteSection.mockRejectedValueOnce(new Error("Section not found"));
      renderGrid(withSections());

      fireEvent.click(
        inSection("Empty").getByRole("button", { name: "Delete section" })
      );

      await waitFor(() =>
        expect(toaster.create).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Couldn't delete the section",
            description: "Section not found",
            type: "error",
          })
        )
      );
    });

    it("offers neither to someone else's dashboard", () => {
      useAuthStore.setState({ userId: "someone-else" });
      renderGrid(withSections());

      expect(
        screen.queryByRole("button", { name: "Rename section" })
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Delete section" })
      ).toBeNull();
    });
  });
});
