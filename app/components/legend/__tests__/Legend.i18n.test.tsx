// @vitest-environment happy-dom
import { ChakraProvider } from "@chakra-ui/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Legend } from "../Legend";
import { LegendDatasetsButton } from "../LegendDatasetsButton";
import { LegendSequential } from "../LegendSequential";
import { buildParams } from "../legendModel";
import type { ImageryLegendGroup, LegendEntry, LegendLayer } from "../types";
import {
  captureMetaLabel,
  imageryLegendParams,
  toImageryMeta,
} from "@/app/utils/imagery";
import { CAPTURE_STATUS_COPY } from "@/src/features/imagery";
import {
  catalogs,
  englishT,
  englishText,
  i18n,
  type MessageKey,
} from "@/src/shared/lib/i18n";
import system from "@/src/shared/ui/theme";

vi.mock("@/src/features/imagery/api/planet-status", () => ({
  fetchPlanetStatus: vi.fn(async () => "available"),
}));

const LOCALE = "es";

const imageryMeta = toImageryMeta({
  item_count: 9,
  start_date: "2026-06-12",
  end_date: "2026-06-16",
  target_date: "2026-06-15",
  max_cloud_cover: 50,
  aoi_names: ["Paracas National Reserve"],
});

/**
 * One dataset layer (with a context layer and a sequential ramp) and the
 * imagery entry, their labels built by the model in the language on show.
 */
function legendLayers(): LegendEntry[] {
  const dataset: LegendLayer = {
    id: "dataset-4",
    title: "Tree cover loss",
    opacity: 100,
    info: {
      dataset: {
        dataset_name: "Tree cover loss",
        summary: "Loss of tree cover.",
      },
    },
    params: buildParams(
      {},
      {
        startDate: "2001-01-01",
        endDate: "2024-12-31",
        parameters: { canopy_cover: 30 },
      },
      undefined
    ),
    contextLayer: {
      id: "context-1",
      title: "Primary forest",
      color: "#658022",
      opacity: 100,
    },
    symbology: (
      <LegendSequential
        unit="ha"
        minLabel="0"
        maxLabel="100"
        color={["#fff", "#000"]}
      />
    ),
  };
  const imagery: ImageryLegendGroup = {
    kind: "imagery",
    id: "imagery-group",
    title: "Satellite Imagery",
    subtitle: "Sentinel-2 · True color",
    opacity: 100,
    params: imageryLegendParams(imageryMeta),
    info: "Sentinel-2 true-color mosaic built from 9 scenes.",
    captures: [
      {
        layerId: "imagery-new",
        areaLabel: "Paracas National Reserve",
        dateLabel: "Jun 12 – 16, 2026",
        metaLabel: captureMetaLabel(imageryMeta),
        live: true,
      },
    ],
    areaCount: 1,
    updating: false,
    sentinel2: {
      request: {
        aois: [{ source: "wdpa", srcId: "1" }],
        aoiNames: ["Paracas National Reserve"],
        targetDate: "2026-06-15",
        windowDays: 7,
        maxCloudCover: 50,
        maxItems: 50,
        sort: "cloud",
      },
      status: "ok",
    },
  };
  return [dataset, imagery];
}

function renderLegend(layers: LegendEntry[]) {
  return render(
    <ChakraProvider value={system}>
      <Legend
        layers={layers}
        aois={[{ layerId: "aoi-1", name: "Paracas National Reserve" }]}
        onRemoveAoi={() => {}}
        headerAction={<LegendDatasetsButton />}
      />
    </ChakraProvider>
  );
}

/** Every text node and aria-label on the page, trimmed. */
function renderedStrings(): string[] {
  const strings: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (text) strings.push(text);
  }
  document.querySelectorAll("[aria-label]").forEach((element) => {
    strings.push(element.getAttribute("aria-label")!.trim());
  });
  return strings;
}

/** Sample values for the placeholders of the legend chrome messages. */
const SAMPLE_VALUES = {
  name: "Paracas National Reserve",
  layer: "Tree cover loss",
  about: "Tree cover loss",
  date: "Jun 12 – 16, 2026",
  limit: "<50%",
  count: 9,
  captures: 1,
  areas: 1,
};

/**
 * The English legend chrome, as rendered: every `legend.*`, chip label and
 * context button message (and the info buttons' "About …") that the locale
 * words differently.
 */
function englishChrome(): string[] {
  const keys = (Object.keys(catalogs.en) as MessageKey[]).filter(
    (key) =>
      key.startsWith("legend.") ||
      key.startsWith("paramChip.") ||
      key.startsWith("chat.context.") ||
      key === "infoTooltip.about"
  );
  const strings = keys
    .filter((key) => catalogs[LOCALE][key] !== catalogs.en[key])
    .flatMap((key) => [
      englishT(key, SAMPLE_VALUES),
      englishT(key, { ...SAMPLE_VALUES, about: "Satellite Imagery" }),
      englishT(key, { ...SAMPLE_VALUES, layer: "Satellite Imagery" }),
      englishT(key, { ...SAMPLE_VALUES, layer: "Primary forest" }),
    ]);
  return [...new Set(strings)];
}

describe("Legend in a non-English locale", () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage(LOCALE));
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("shows no English chrome for a dataset layer and the imagery entry", async () => {
    renderLegend(legendLayers());
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("legend.imagery.captures.expand"),
          // The entry body may still be opening (Collapsible's animation).
          hidden: true,
        })
      );
    });

    const rendered = new Set(renderedStrings());
    const leaks = englishChrome().filter((text) => rendered.has(text));
    expect(leaks).toEqual([]);

    // The chrome is there, in the locale: the badges, the capture summary
    // and the Datasets button.
    for (const key of [
      "legend.title",
      "paramChip.years",
      "paramChip.canopy",
      "paramChip.dates",
      "legend.imagery.cloud",
      "paramChip.area",
      "chat.context.datasets",
    ] as const) {
      expect(rendered.has(i18n.t(key)), key).toBe(true);
    }
    expect(
      rendered.has(
        i18n.t("legend.imagery.captures.summary", { captures: 1, areas: 1 })
      )
    ).toBe(true);
  });

  it("says a client capture's scene search is running in the locale", () => {
    const [dataset, imagery] = legendLayers();
    renderLegend([
      dataset,
      { ...(imagery as ImageryLegendGroup), updating: true },
    ]);

    const searching = CAPTURE_STATUS_COPY.searching.panel;
    expect(screen.getByText(i18n.t(searching.key))).toBeDefined();
    expect(screen.queryByText(englishText(searching))).toBeNull();
  });

  it("titles the imagery info popover in the locale", async () => {
    renderLegend(legendLayers());
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("infoTooltip.about", { about: "Satellite Imagery" }),
          hidden: true,
        })
      );
    });

    expect(
      (await screen.findAllByText(i18n.t("legend.info.title"))).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(englishT("legend.info.title"))).toBeNull();
  });

  it("keeps the legend's state when the locale changes", async () => {
    await act(() => i18n.changeLanguage("en"));
    const layers = legendLayers();
    renderLegend(layers);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Collapse legend" }));
    });
    await act(() => i18n.changeLanguage(LOCALE));

    // Still collapsed, now offering to expand in the new language.
    expect(
      screen.getByRole("button", {
        name: i18n.t("legend.expand"),
      })
    ).toBeDefined();
    expect(screen.getByText(i18n.t("legend.title"))).toBeDefined();
  });
});
