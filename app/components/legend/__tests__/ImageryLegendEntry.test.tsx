// @vitest-environment happy-dom
import { ChakraProvider } from "@chakra-ui/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useState } from "react";
import { ImageryLegendEntry } from "../ImageryLegendEntry";
import { Legend } from "../Legend";
import type {
  ImageryLegendCapture,
  ImageryLegendGroup,
  LayerActionArgs,
} from "../types";
import { PLANET_METADATA } from "@/app/constants/planet-metadata";
import system from "@/src/shared/ui/theme";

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
      thumbnailUrl: "https://tiles.example.com/10/301/520.png",
    },
  ],
  areaCount: 2,
  updating: false,
};

let actions: LayerActionArgs[];

/** Opens the captures list; Zag shows the list on its next frame. */
async function openCaptures() {
  const toggle = screen.getByRole("button", { name: "Captures" });
  fireEvent.click(toggle);
  const list = document.getElementById(toggle.getAttribute("aria-controls")!);
  await waitFor(() => expect(list?.hidden).toBe(false));
}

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

type EntryProps = Partial<
  Pick<Parameters<typeof ImageryLegendEntry>[0], "expanded" | "onToggleExpand">
>;

function entry(
  overrides: Partial<ImageryLegendGroup> = {},
  props: EntryProps = { expanded: true }
) {
  return (
    <ChakraProvider value={system}>
      <ImageryLegendEntry
        {...baseGroup}
        {...overrides}
        {...props}
        onLayerAction={(args) => actions.push(args)}
      />
    </ChakraProvider>
  );
}

function renderEntry(
  overrides: Partial<ImageryLegendGroup> = {},
  props?: EntryProps
) {
  return render(entry(overrides, props));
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

  it("collapses the captures list by default and expands it on demand", async () => {
    renderEntry();

    expect(screen.getByText("3 captures · 2 areas")).toBeDefined();
    await openCaptures();

    // "Paracas National Reserve" appears twice: the AREA chip and the
    // captures-list area header revealed by the toggle.
    expect(screen.getAllByText("Paracas National Reserve")).toHaveLength(2);
    expect(screen.getByText("Pacaya-Samiria")).toBeDefined();
    expect(screen.getByText("Jun 12 – 16, 2026")).toBeDefined();
  });

  it("marks the live capture by its filled radio and a semibold date only", async () => {
    // Zag's radio group state machine cannot be actuated through happy-dom
    // synthetic events, so assert the rendered checked state; the
    // onValueChange → imagery-select wiring is a one-line callback.
    const { container } = renderEntry();
    await openCaptures();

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

  it("keeps captures not on the map legible, 4.5:1 or more on white", async () => {
    renderEntry();
    await openCaptures();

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

  it("gives each capture a 24px remove target beside its radio", async () => {
    renderEntry();
    await openCaptures();

    const remove = screen.getByRole("button", {
      name: "Remove capture: May 2 – 9, 2026, Sentinel-2 · cloud <30% · 8 scenes",
    });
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

  it("fires a remove action for one capture from its row", async () => {
    renderEntry();
    await openCaptures();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove capture: May 2 – 9, 2026, Sentinel-2 · cloud <30% · 8 scenes",
      })
    );

    expect(actions).toEqual([
      { action: "imagery-remove", payload: { id: "imagery-old" } },
    ]);
  });

  it("fires a group remove action from the header control", () => {
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Remove all imagery" }));

    expect(actions).toContainEqual({
      action: "remove",
      payload: { id: "imagery-group" },
    });
  });

  it("makes the title a button that opens and closes the entry", () => {
    const onToggleExpand = vi.fn();
    const { rerender } = renderEntry({}, { expanded: false, onToggleExpand });

    const title = screen.getByRole("button", { name: "Satellite Imagery" });
    // A native button: Tab reaches it, Enter and Space press it.
    expect(title.tagName).toBe("BUTTON");
    expect(title.getAttribute("aria-expanded")).toBe("false");
    const body = document.getElementById(title.getAttribute("aria-controls")!);
    expect(body?.textContent).toContain("Sentinel-2 · True color");

    fireEvent.click(title);
    expect(onToggleExpand).toHaveBeenCalledOnce();

    rerender(entry({}, { expanded: true, onToggleExpand }));
    expect(title.getAttribute("aria-expanded")).toBe("true");
  });

  it("makes the captures toggle a button described by its summary", async () => {
    renderEntry();

    const toggle = screen.getByRole("button", {
      name: "Captures",
      description: "3 captures · 2 areas",
    });
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const list = document.getElementById(toggle.getAttribute("aria-controls")!);
    expect(list?.hidden).toBe(true);

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => expect(list?.hidden).toBe(false));
    expect(
      list?.querySelector('[role="radiogroup"]')?.getAttribute("aria-label")
    ).toBe("Capture shown on the map");
  });

  it("names each radio by its row and makes the group one Tab stop", async () => {
    renderEntry();
    await openCaptures();

    // The thumbnail is decorative, so its alt text does not open the name.
    expect(
      screen.getByRole("radio", { name: "Mar 2026 Planet" })
    ).toBeDefined();
    // One shared name: the browser gives the group one Tab stop and moves
    // the choice with the arrow keys.
    const names = screen
      .getAllByRole("radio")
      .map((radio) => (radio as HTMLInputElement).name);
    expect(names).toHaveLength(3);
    expect(new Set(names).size).toBe(1);
    expect(names[0]).not.toBe("");
  });

  it("names each remove button after its capture's row", async () => {
    renderEntry();
    await openCaptures();

    expect(
      screen
        .getAllByRole("button", { name: /^Remove capture: / })
        .map((b) => b.getAttribute("aria-label"))
    ).toEqual([
      "Remove capture: Jun 12 – 16, 2026, Sentinel-2 · cloud <50% · 9 scenes",
      "Remove capture: May 2 – 9, 2026, Sentinel-2 · cloud <30% · 8 scenes",
      "Remove capture: Mar 2026, Planet",
    ]);
  });

  it("names the header buttons, with a tooltip on Remove all imagery", async () => {
    renderEntry();

    expect(
      screen.getByRole("button", { name: "Imagery opacity" })
    ).toBeDefined();
    fireEvent.pointerMove(
      screen.getByRole("button", { name: "Remove all imagery" }),
      { pointerType: "mouse" }
    );
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Remove all imagery"
    );
  });

  it("leaves the captures list closed when a new capture arrives", () => {
    const { rerender } = renderEntry();
    const newCapture: ImageryLegendCapture = {
      layerId: "imagery-newest",
      areaLabel: "Paracas National Reserve",
      dateLabel: "Dec 3, 2026",
      metaLabel: "Sentinel-2 · cloud <50%",
      live: true,
    };
    const withNew = [
      newCapture,
      ...baseGroup.captures.map((c) => ({ ...c, live: false })),
    ];

    // From chat or from Edit: the group shows its search, then the capture.
    rerender(entry({ captures: withNew, updating: true }));
    rerender(entry({ captures: withNew, areaCount: 2 }));

    const toggle = screen.getByRole("button", {
      name: "Captures",
      description: "4 captures · 2 areas",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(
      document.getElementById(toggle.getAttribute("aria-controls")!)?.hidden
    ).toBe(true);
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

  it("offers no Edit for a tiler capture", () => {
    renderEntry();
    expect(screen.queryByRole("button", { name: /edit imagery/i })).toBeNull();
  });
});

/**
 * The entry over a list of captures that the remove action changes as the
 * store does: the capture goes, and when it was on the map the newest one
 * left takes its place (removeImageryCapture).
 */
function StatefulEntry() {
  const [captures, setCaptures] = useState(baseGroup.captures);
  const remove = (id: string) =>
    setCaptures((prev) => {
      const left = prev.filter((c) => c.layerId !== id);
      const wasLive = prev.find((c) => c.layerId === id)?.live;
      return wasLive
        ? left.map((c, i): ImageryLegendCapture => ({ ...c, live: i === 0 }))
        : left;
    });
  return (
    <ImageryLegendEntry
      {...baseGroup}
      captures={captures}
      expanded
      onLayerAction={(args) => {
        if (args.action === "imagery-remove") remove(args.payload.id);
      }}
    />
  );
}

const radioOf = (layerId: string) =>
  screen
    .getAllByRole("radio")
    .find((radio) => (radio as HTMLInputElement).value === layerId);

describe("ImageryLegendEntry focus after a remove", () => {
  it("moves focus to the radio of the capture now on the map", async () => {
    render(
      <ChakraProvider value={system}>
        <StatefulEntry />
      </ChakraProvider>
    );
    await openCaptures();

    fireEvent.click(
      screen.getByRole("button", { name: /^Remove capture: Jun 12 – 16/ })
    );

    // The newest capture left took the removed one's place on the map.
    expect(document.activeElement).toBe(radioOf("imagery-old"));
  });

  it("keeps focus on the live capture when a hidden one goes", async () => {
    render(
      <ChakraProvider value={system}>
        <StatefulEntry />
      </ChakraProvider>
    );
    await openCaptures();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove capture: Mar 2026, Planet" })
    );

    expect(document.activeElement).toBe(radioOf("imagery-new"));
  });

  it("moves focus out before the last capture or all imagery goes", async () => {
    const calls: string[] = [];
    const props = {
      expanded: true,
      focusOutside: () => calls.push("focus"),
      onLayerAction: (args: LayerActionArgs) => calls.push(args.action),
    };
    render(
      <ChakraProvider value={system}>
        <ImageryLegendEntry
          {...baseGroup}
          captures={[baseGroup.captures[0]]}
          areaCount={1}
          {...props}
        />
      </ChakraProvider>
    );
    await openCaptures();

    fireEvent.click(screen.getByRole("button", { name: /^Remove capture: / }));
    fireEvent.click(screen.getByRole("button", { name: "Remove all imagery" }));

    expect(calls).toEqual(["focus", "imagery-remove", "focus", "remove"]);
  });

  it("lands on the legend's collapse button when the imagery goes", () => {
    render(
      <ChakraProvider value={system}>
        <Legend layers={[baseGroup]} onLayerAction={() => {}} />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove all imagery" }));

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Collapse legend" })
    );
  });
});
