// @vitest-environment happy-dom
import { ChakraProvider } from "@chakra-ui/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageryLegendEntry } from "../ImageryLegendEntry";
import type { ImageryLegendGroup, LayerActionArgs } from "../types";
import { PLANET_METADATA } from "@/app/constants/planet-metadata";
import system from "@/src/shared/ui/theme";

vi.mock("@/src/features/imagery/api/planet-status", () => ({
  fetchPlanetStatus: vi.fn(async () => "available"),
}));

const baseGroup: ImageryLegendGroup = {
  kind: "imagery",
  id: "imagery-group",
  title: "Satellite Imagery",
  subtitle: "Sentinel-2 · True color",
  opacity: 100,
  params: [
    { label: "DATES", value: "Jun 12 – Jun 16, 2026", maxValueWidth: "26ch" },
    { label: "CLOUD", value: "< 50%" },
    { label: "AREA", value: "Paracas National Reserve" },
  ],
  info: "Sentinel-2 true-color mosaic built from 9 scenes.",
  note: undefined,
  captures: [
    {
      layerId: "imagery-new",
      areaLabel: "Paracas National Reserve",
      dateLabel: "Jun 12 – 16, 2026",
      metaLabel: "Sentinel-2 · cloud <50% · 9 scenes",
      live: true,
    },
    {
      layerId: "imagery-old",
      areaLabel: "Paracas National Reserve",
      dateLabel: "May 2 – 9, 2026",
      metaLabel: "Sentinel-2 · cloud <30% · 8 scenes",
      live: false,
    },
    {
      layerId: "imagery-other",
      areaLabel: "Pacaya-Samiria",
      dateLabel: "Mar 2026",
      metaLabel: "Planet",
      live: false,
    },
  ],
  areaCount: 2,
  updating: false,
};

let actions: LayerActionArgs[];

/**
 * The declarations of the rules Chakra wrote for an element's own style
 * props. happy-dom computes no style from Chakra's sheets, so the tests read
 * the rules instead.
 */
function ownStyle(element: Element): string {
  const css = Array.from(
    document.querySelectorAll("style"),
    (sheet) => sheet.textContent
  ).join("");
  const name = Array.from(element.classList).find((c) => c.startsWith("css-"));
  return Array.from(
    css.matchAll(new RegExp(`\\.${name}\\{([^}]*)\\}`, "g")),
    (match) => match[1]
  ).join(";");
}

/** WCAG contrast ratio of a #RRGGBB colour on white. */
function contrastOnWhite(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

function renderEntry(overrides: Partial<ImageryLegendGroup> = {}) {
  return render(
    <ChakraProvider value={system}>
      <ImageryLegendEntry
        {...baseGroup}
        {...overrides}
        expanded
        onLayerAction={(args) => actions.push(args)}
      />
    </ChakraProvider>
  );
}

describe("ImageryLegendEntry", () => {
  beforeEach(() => {
    actions = [];
  });

  it("renders title, badge, subtitle and parameter chips", () => {
    renderEntry();

    expect(screen.getByText("Satellite Imagery")).toBeDefined();
    expect(screen.getByText("Imagery")).toBeDefined();
    expect(screen.getByText("Sentinel-2 · True color")).toBeDefined();
    for (const label of ["DATES", "CLOUD", "AREA"]) {
      expect(screen.getByText(label)).toBeDefined();
    }
  });

  it("collapses the captures list by default and expands it on demand", () => {
    renderEntry();

    expect(screen.getByText("3 captures · 2 areas")).toBeDefined();
    const toggle = screen.getByRole("button", { name: "Expand captures" });

    fireEvent.click(toggle);

    // "Paracas National Reserve" appears twice: the AREA chip and the
    // captures-list area header revealed by the toggle.
    expect(screen.getAllByText("Paracas National Reserve")).toHaveLength(2);
    expect(screen.getByText("Pacaya-Samiria")).toBeDefined();
    expect(screen.getByText("Jun 12 – 16, 2026")).toBeDefined();
  });

  it("marks the live capture by its filled radio and a semibold date only", () => {
    // Zag's radio group state machine cannot be actuated through happy-dom
    // synthetic events, so assert the rendered checked state; the
    // onValueChange → imagery-select wiring is a one-line callback.
    const { container } = renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    const radios = Array.from(
      container.querySelectorAll<HTMLInputElement>("input[type=radio]")
    );
    expect(radios.map((r) => r.checked)).toEqual([true, false, false]);
    expect(screen.queryByText("LIVE")).toBeNull();
    expect(ownStyle(screen.getByText("Jun 12 – 16, 2026"))).toContain(
      "font-weight:var(--chakra-font-weights-semibold)"
    );
    expect(ownStyle(screen.getByText("May 2 – 9, 2026"))).toContain(
      "font-weight:var(--chakra-font-weights-normal)"
    );
  });

  it("keeps captures not on the map legible, 4.5:1 or more on white", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    expect(ownStyle(screen.getByText("May 2 – 9, 2026"))).toContain(
      "color:var(--chakra-colors-neutral-600)"
    );
    expect(
      ownStyle(screen.getByText("Sentinel-2 · cloud <30% · 8 scenes"))
    ).toContain("color:var(--chakra-colors-neutral-500)");
    for (const token of ["colors.neutral.600", "colors.neutral.500"]) {
      expect(contrastOnWhite(system.token(token))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives each capture a 24px remove target beside its radio", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    const remove = screen.getByLabelText("Remove the May 2 – 9, 2026 capture");
    // Outside the radio's label, so a click on it never picks the capture.
    expect(remove.closest("label")).toBeNull();
    expect(remove.previousElementSibling?.tagName).toBe("LABEL");
    expect(ownStyle(remove)).toContain("min-width:var(--chakra-sizes-6)");
    expect(ownStyle(remove)).toContain("height:var(--chakra-sizes-6)");
    expect(system.token("sizes.6")).toBe("1.5rem");
    expect(ownStyle(remove.parentElement!)).toContain(
      "gap:var(--chakra-spacing-2)"
    );
    expect(system.token("spacing.2")).toBe("0.5rem");
  });

  it("fires a remove action for one capture from its row", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    fireEvent.click(
      screen.getByLabelText("Remove the May 2 – 9, 2026 capture")
    );

    expect(actions).toEqual([
      { action: "imagery-remove", payload: { id: "imagery-old" } },
    ]);
  });

  it("fires a group remove action from the header control", () => {
    renderEntry();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove satellite imagery" })
    );

    expect(actions).toContainEqual({
      action: "remove",
      payload: { id: "imagery-group" },
    });
  });

  it("shows the updating state instead of the summary while rebuilding", () => {
    renderEntry({ updating: true });

    expect(screen.getByText("Updating mosaic…")).toBeDefined();
    expect(screen.queryByText("DATES")).toBeNull();
    expect(screen.queryByText(/captures ·/)).toBeNull();
  });

  it("opens the full metadata dialog from the info button", async () => {
    renderEntry({ metadata: PLANET_METADATA, imageDate: "2025-08-01" });

    fireEvent.click(
      screen.getByRole("button", { name: "About Planet Satellite Imagery" })
    );

    expect(await screen.findByText("Planet Satellite Imagery")).toBeDefined();
    expect(screen.getByText("Frequency of updates")).toBeDefined();
    expect(screen.getByText(/Image © 2025 Planet Labs Inc\./)).toBeDefined();
  });

  it("pluralises the captures summary correctly for a single capture", () => {
    renderEntry({
      captures: [baseGroup.captures[0]],
      areaCount: 1,
    });

    expect(screen.getByText("1 capture · 1 area")).toBeDefined();
  });

  it("offers Edit for a capture rendered in the browser", () => {
    renderEntry({
      sentinel2: {
        request: {
          aois: [{ source: "gadm", srcId: "PER.11_1" }],
          aoiNames: ["Paracas National Reserve"],
          targetDate: "2026-06-15",
          windowDays: 7,
          maxCloudCover: 20,
          maxItems: 50,
          sort: "cloud",
        },
        status: "ok",
      },
    });
    expect(screen.getByRole("button", { name: /edit imagery/i })).toBeDefined();
  });

  it("offers no Edit for a server-mosaic Sentinel-2 capture", () => {
    renderEntry();
    expect(screen.queryByRole("button", { name: /edit imagery/i })).toBeNull();
  });

  it("offers only the date Edit while a Sentinel-2 capture is live", () => {
    renderEntry({
      sentinel2: {
        request: {
          aois: [{ source: "gadm", srcId: "PER.11_1" }],
          aoiNames: ["Paracas National Reserve"],
          targetDate: "2026-06-15",
          windowDays: 7,
          maxCloudCover: 20,
          maxItems: 50,
          sort: "cloud",
        },
        status: "ok",
      },
    });
    expect(
      screen.getByRole("button", {
        name: "Edit imagery date, window and cloud cover",
      })
    ).toBeDefined();
    expect(
      screen.queryByRole("button", { name: "Edit imagery month" })
    ).toBeNull();
  });

  describe("with a live Planet capture", () => {
    const planetGroup: Partial<ImageryLegendGroup> = {
      subtitle: "Planet · Monthly mosaic",
      metadata: PLANET_METADATA,
      imageDate: "2026-03-01",
      planet: { layerId: "imagery-planet:2026-03", month: "2026-03" },
    };

    beforeEach(() => {
      // happy-dom has no layout. Give the page and every box a size, or the
      // popover takes its trigger for detached and hides its content.
      const page = document.documentElement;
      vi.spyOn(page, "clientWidth", "get").mockReturnValue(1024);
      vi.spyOn(page, "clientHeight", "get").mockReturnValue(768);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ x: 100, y: 300, width: 40, height: 20 })
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("offers the month Edit, not the date Edit", () => {
      renderEntry(planetGroup);

      expect(
        screen.getByRole("button", { name: "Edit imagery month" })
      ).toBeDefined();
      expect(
        screen.queryByRole("button", {
          name: "Edit imagery date, window and cloud cover",
        })
      ).toBeNull();
    });

    it("asks for the picked month of the live capture", async () => {
      renderEntry(planetGroup);

      fireEvent.click(
        screen.getByRole("button", { name: "Edit imagery month" })
      );
      fireEvent.click(await screen.findByRole("button", { name: "May 2026" }));
      fireEvent.click(screen.getByRole("button", { name: "Show imagery" }));

      await waitFor(() =>
        expect(actions).toEqual([
          {
            action: "imagery-planet-month",
            payload: { id: "imagery-planet:2026-03", month: "2026-05" },
          },
        ])
      );
    });
  });
});
