// @vitest-environment happy-dom
/**
 * An analysis card in a non-English locale (PZB-1800): the real workspace and
 * widget card, so a string left in English anywhere in the container fails.
 */
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import InsightWorkspace from "../InsightWorkspace";
import WidgetMessage from "../WidgetMessage";
import { AnalysisCard } from "../AnalysisCard";
import useInsightStore from "@/app/store/insightStore";
import { DATASET_IDS } from "@/app/constants/datasets";
import type { InsightWidget } from "@/src/entities/insight";
import { CATEGORY_WIDGET } from "@/src/features/net-flux/model/__tests__/fixtures";
import {
  catalogs,
  englishT,
  i18n,
  type MessageKey,
} from "@/src/shared/lib/i18n";

const LOCALE = "fr";
const AREA = "Pará";
const DATASET = "Tree cover loss";

const curated: InsightWidget = {
  id: "i1-chart-0",
  insightId: "i1",
  chartPosition: 0,
  type: "line",
  title: `${DATASET} in ${AREA}`,
  titleMessage: {
    key: "analysis.title.datasetInLocation",
    values: { dataset: DATASET, location: AREA },
  },
  description: "",
  data: Array.from({ length: 12 }, (_, i) => ({
    tree_cover_loss_year: String(2010 + i),
    area_ha: 1234.5 + i,
  })),
  xAxis: "tree_cover_loss_year",
  yAxis: "area_ha",
  curated: true,
  analysisInputs: {
    recorded: true,
    areas: [{ name: AREA }],
    datasets: [{ id: DATASET_IDS.treeCoverLoss, name: DATASET }],
    canopyCover: [30],
    years: [{ start: 2010, end: 2021 }],
  },
};

const netFlux: InsightWidget = {
  ...CATEGORY_WIDGET,
  id: "i2-chart-1",
  insightId: "i2",
  title: "Land GHG flux over time",
  titleMessage: { key: "analysis.title.landFlux" },
  backendTitle: CATEGORY_WIDGET.title,
  curated: true,
};

const fluxTree: InsightWidget = {
  id: "i3-chart-0",
  insightId: "i3",
  type: "hierarchical-bar",
  title: "Net GHG flux (annual average)",
  titleMessage: { key: "analysis.title.netFluxAverage" },
  description: "",
  data: [
    {
      id: "all_land",
      parent_id: null,
      label: "All land",
      avg_emissions: 9e8,
      avg_removals: -4e8,
    },
    {
      id: "land_use",
      parent_id: "all_land",
      label: "Land use",
      avg_emissions: 7e8,
      avg_removals: -4e8,
    },
    {
      id: "soil",
      parent_id: "land_use",
      label: "Soil",
      avg_emissions: 1e8,
      avg_removals: null,
    },
    {
      id: "agriculture",
      parent_id: "all_land",
      label: "Agriculture",
      avg_emissions: 2e8,
      avg_removals: null,
    },
  ],
  xAxis: "",
  yAxis: "",
  curated: true,
};

/** Titles and column names the model wrote: they stay as they are. */
const generated: InsightWidget = {
  id: "i4-chart-0",
  insightId: "i4",
  type: "bar",
  title: "Loss by municipality",
  description: "Altamira lost the most.",
  data: [{ name: "Altamira", area_ha: 5 }],
  xAxis: "name",
  yAxis: "area_ha",
  curated: false,
  generation: {
    codeact_parts: [
      { type: "code_block", content: btoa('get("https://example.org/data")') },
      { type: "execution_output", content: btoa("42") },
    ],
    source_urls: ["https://example.org/data"],
  },
};

const wrap = (node: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChakraProvider value={defaultSystem}>{node}</ChakraProvider>
    </QueryClientProvider>
  );

const renderWorkspace = (...widgets: InsightWidget[]) => {
  useInsightStore.getState().addInsights(widgets);
  return wrap(<InsightWorkspace />);
};

/** Every text node, aria-label and title on the page, trimmed. */
function renderedStrings(): Set<string> {
  const strings = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    strings.add(node.textContent?.trim() ?? "");
  for (const attribute of ["aria-label", "title"])
    document
      .querySelectorAll(`[${attribute}]`)
      .forEach((el) => strings.add(el.getAttribute(attribute)!.trim()));
  return strings;
}

const SAMPLE_VALUES = {
  dataset: DATASET,
  location: AREA,
  area: AREA,
  provider: "Claude",
  label: englishT("analysis.caption.source"),
  column: "Area (ha)",
  about: englishT("infoTooltip.thisChart"),
  name: "All land",
  unit: englishT("analysis.flux.unit"),
  title: "Loss by municipality",
  index: 1,
  step: 1,
  total: 2,
  from: 1,
  to: 10,
  count: 12,
};

/**
 * The English wording of every container message the locale words differently.
 * The generated chart's own "Name" and "Area (ha)" are the model's words.
 */
const ENGLISH = (Object.keys(catalogs.en) as MessageKey[])
  .filter((key) => /^(analysis|downloadMenu|paramChip|infoTooltip)\./.test(key))
  .filter((key) => catalogs[LOCALE][key] !== catalogs.en[key])
  .map((key) => englishT(key, SAMPLE_VALUES));

const leaks = (except: string[] = []) => {
  const rendered = renderedStrings();
  return ENGLISH.filter((text) => rendered.has(text) && !except.includes(text));
};

const button = (key: MessageKey) =>
  screen.getByRole("button", { name: i18n.t(key) });

describe("an analysis card in a non-English locale", () => {
  beforeEach(async () => {
    useInsightStore.getState().clearInsights();
    useInsightStore.setState({ isWorkspaceCollapsed: false });
    await act(() => i18n.changeLanguage(LOCALE));
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("shows no English static string on a template analysis", () => {
    renderWorkspace(curated, netFlux);
    // The newest analysis leads; the template one is the next.
    fireEvent.click(button("analysis.workspace.next"));
    fireEvent.click(button("analysis.params.toggle"));
    expect(leaks()).toEqual([]);

    fireEvent.click(button("analysis.widget.table"));
    expect(leaks()).toEqual([]);

    const rendered = renderedStrings();
    expect(rendered).toContain("Tree cover loss : Pará");
    expect(rendered).toContain("ZONE");
    expect(rendered).toContain("CANOPÉE");
    expect(rendered).toContain("Superficie (ha)");
    expect(rendered).toContain("1\u202f234,5");
    expect(rendered).toContain("1–10 sur 12");
  });

  it.each([
    ["net flux", netFlux, "Émissions"],
    ["flux tree", fluxTree, "Toutes les terres"],
  ])("shows no English static string on the %s chart", (_, widget, sample) => {
    renderWorkspace(widget);
    expect(leaks()).toEqual([]);
    expect(renderedStrings()).toContain(sample);

    fireEvent.click(button("analysis.widget.table"));
    expect(leaks()).toEqual([]);
  });

  it("translates the generation record around the model's own words", async () => {
    wrap(<WidgetMessage widget={generated} />);
    fireEvent.click(button("analysis.widget.showWorking.tooltip"));
    await screen.findByText(i18n.t("analysis.provenance.eyebrow"));
    expect(leaks()).toEqual([]);

    const rendered = renderedStrings();
    expect(rendered).toContain(i18n.t("analysis.provenance.copyCode"));
    expect(rendered).toContain("Loss by municipality");
  });

  it("keeps the model's column names as written", () => {
    wrap(<WidgetMessage widget={generated} />);
    fireEvent.click(button("analysis.widget.table"));
    expect(renderedStrings()).toContain("Name");
    expect(leaks(["Name"])).toEqual([]);
  });

  it("translates the chat card", () => {
    wrap(
      <AnalysisCard
        widget={{ ...curated, datasetName: DATASET }}
        timestamp={new Date(Date.now() - 3 * 86_400_000).toISOString()}
      />
    );
    expect(leaks()).toEqual([]);
    expect(renderedStrings()).toContain("il y a 3 jours");
  });

  it("keeps its state when the language changes", async () => {
    await act(() => i18n.changeLanguage("en"));
    renderWorkspace(curated);
    fireEvent.click(button("analysis.widget.fitYAxis"));
    fireEvent.click(button("analysis.params.toggle"));

    await act(() => i18n.changeLanguage(LOCALE));
    expect(
      button("analysis.widget.fitYAxis").getAttribute("aria-pressed")
    ).toBe("true");
    expect(button("analysis.params.toggle").getAttribute("aria-expanded")).toBe(
      "true"
    );

    fireEvent.click(button("analysis.widget.table"));
    await act(() => i18n.changeLanguage("zh"));
    expect(button("analysis.widget.table").getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("keeps the flux tree's open branches when the language changes", async () => {
    renderWorkspace(fluxTree);
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("analysis.flux.collapse", {
          name: "Utilisation des terres",
        }),
      })
    );
    await act(() => i18n.changeLanguage("es"));
    expect(
      screen.getByRole("button", {
        name: i18n.t("analysis.flux.expand", { name: "Uso del suelo" }),
      })
    ).toBeTruthy();
  });
});
