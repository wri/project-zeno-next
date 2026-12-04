// @vitest-environment happy-dom
/**
 * Every chart card says how it was made (PZB-1738): in the workspace, in a
 * host with no shell of its own (today /chart-debug) and on paper. A curated
 * card names its dataset from the recorded inputs only, never from
 * `datasetName` (the chat's guess from the map) and never when there are
 * several.
 */
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));
// Chart rendering is ChartWidget's contract; these tests are about the caption.
vi.mock("@/app/components/widgets/ChartWidget", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => <div data-testid="chart" />,
}));

import WidgetMessage from "../WidgetMessage";
import { TREE_COVER_LOSS_DATASET_ID } from "@/app/constants/datasets";
import type { InsightWidget } from "@/src/entities/insight";
import type { AnalysisInputs } from "@/src/entities/insight";

const inputs: AnalysisInputs = {
  recorded: true,
  areas: [{ name: "Pará" }],
  datasets: [{ id: TREE_COVER_LOSS_DATASET_ID, name: "Tree cover loss" }],
  canopyCover: [30],
  years: [{ start: 2001, end: 2024 }],
};

const widget = (over: Partial<InsightWidget> = {}): InsightWidget => ({
  id: "w-1",
  type: "line",
  title: "Loss in Pará",
  description: "",
  data: [{ year: 2020, area_ha: 1 }],
  xAxis: "year",
  yAxis: "area_ha",
  curated: true,
  ...over,
});

const renderCard = (
  w: InsightWidget,
  opts: { inWorkspace?: boolean; print?: boolean } = {}
) =>
  render(
    <ChakraProvider value={defaultSystem}>
      <WidgetMessage widget={w} {...opts} />
    </ChakraProvider>
  );

const caption = () => screen.getByText(/^(SOURCE|AI-ASSISTED)/);

describe("WidgetMessage caption", () => {
  it("labels a curated card SOURCE DATA", () => {
    renderCard(widget());

    expect(caption().textContent).toBe("SOURCE DATA · Learn more");
  });

  it("names the recorded dataset, and the name opens its metadata", () => {
    renderCard(widget({ analysisInputs: inputs }));

    expect(caption().textContent).toBe("SOURCE: Tree cover loss · Learn more");
    expect(
      screen.getByRole("button", { name: "Tree cover loss" })
    ).toBeTruthy();
  });

  it("names no dataset from datasetName alone", () => {
    renderCard(widget({ datasetName: "Tree cover loss" }));

    expect(caption().textContent).toBe("SOURCE DATA · Learn more");
  });

  it("names no dataset when the analysis read several", () => {
    renderCard(
      widget({
        analysisInputs: {
          ...inputs,
          datasets: [
            { id: TREE_COVER_LOSS_DATASET_ID, name: "Tree cover loss" },
            { id: 3, name: "SBTN Natural Lands Map" },
          ],
        },
      })
    );

    expect(caption().textContent).toBe("SOURCE DATA · Learn more");
  });

  it("names no dataset on an AI chart, even when it is recorded", () => {
    renderCard(
      widget({
        curated: false,
        generation: { code: "print(1)" } as InsightWidget["generation"],
        analysisInputs: inputs,
      })
    );

    expect(caption().textContent).toBe("AI-ASSISTED · Learn more");
  });

  it("labels an AI chart and keeps its disclaimer block", () => {
    renderCard(
      widget({
        curated: false,
        generation: { code: "print(1)" } as InsightWidget["generation"],
      })
    );

    expect(caption().textContent).toBe("AI-ASSISTED · Learn more");
    expect(screen.getByText(/AI models may produce/)).toBeTruthy();
  });

  it("names the recorded dataset of a direct analysis in the workspace", () => {
    renderCard(widget({ analysisInputs: inputs }), { inWorkspace: true });

    expect(caption().textContent).toBe("SOURCE: Tree cover loss · Learn more");
  });

  it("keeps the caption label on a print card", () => {
    renderCard(widget({ analysisInputs: inputs }), {
      inWorkspace: true,
      print: true,
    });

    // happy-dom cannot apply @media print, so hiding "Learn more" and printing
    // the name as plain text are InsightCaption's CSS, not asserted here.
    expect(caption().textContent).toContain("SOURCE: Tree cover loss");
  });
});
