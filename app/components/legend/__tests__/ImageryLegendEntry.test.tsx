// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageryLegendEntry } from "../ImageryLegendEntry";
import type { ImageryLegendGroup, LayerActionArgs } from "../types";
import { PLANET_METADATA } from "@/app/constants/planet-metadata";

vi.mock("@/src/features/imagery/api/planet-status", () => ({
  fetchPlanetStatus: vi.fn(async () => "available"),
}));

const baseGroup: ImageryLegendGroup = {
  kind: "imagery",
  id: "imagery-group",
  title: "Satellite Imagery",
  subtitle: "Sentinel-2 · True-colour",
  opacity: 100,
  params: [
    { label: "DATES", value: "Jun 12 – Jun 16, 2026", maxValueWidth: "26ch" },
    { label: "WINDOW", value: "±30 days" },
    { label: "CLOUD", value: "< 50%" },
    { label: "AREA", value: "Paracas National Reserve" },
  ],
  info: "Sentinel-2 true-colour mosaic built from 9 scenes.",
  note: undefined,
  captures: [
    {
      layerId: "imagery-new",
      areaLabel: "Paracas National Reserve",
      dateLabel: "15 Jun 2026",
      metaLabel: "cloud <50% · 9 scenes",
      live: true,
    },
    {
      layerId: "imagery-old",
      areaLabel: "Paracas National Reserve",
      dateLabel: "15 May 2026",
      metaLabel: "cloud <30% · 8 scenes",
      live: false,
    },
    {
      layerId: "imagery-other",
      areaLabel: "Pacaya-Samiria",
      dateLabel: "02 Jun 2026",
      metaLabel: "cloud <30% · 6 scenes",
      live: false,
    },
  ],
  areaCount: 2,
  updating: false,
};

let actions: LayerActionArgs[];

function renderEntry(overrides: Partial<ImageryLegendGroup> = {}) {
  return render(
    <ChakraProvider value={defaultSystem}>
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
    expect(screen.getByText("Sentinel-2 · True-colour")).toBeDefined();
    for (const label of ["DATES", "WINDOW", "CLOUD", "AREA"]) {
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
    expect(screen.getByText("15 Jun 2026")).toBeDefined();
    expect(screen.getByText("LIVE")).toBeDefined();
  });

  it("renders one radio per capture, checked on the live capture", () => {
    // Zag's radio group state machine cannot be actuated through happy-dom
    // synthetic events, so assert the rendered checked state; the
    // onValueChange → imagery-select wiring is a one-line callback.
    const { container } = renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    const radios = Array.from(
      container.querySelectorAll<HTMLInputElement>("input[type=radio]")
    );
    expect(radios.map((r) => r.checked)).toEqual([true, false, false]);
  });

  it("fires a remove action for one capture from its row", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Expand captures" }));

    fireEvent.click(screen.getByLabelText("Remove the 15 May 2026 capture"));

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
