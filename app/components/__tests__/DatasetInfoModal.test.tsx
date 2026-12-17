// @vitest-environment happy-dom
/**
 * The LGMS dataset panel now carries David Gibbs' approved copy (PZB-1346):
 * his entry has no Methodology block, so the section drops for LGMS while
 * every other dataset keeps its own.
 *
 * The Data Catalog builds this modal straight from the static card
 * (a DatasetCardConfig passed as DatasetDetails) rather than from an agent
 * response, and it is the only LGMS panel a regular user can open — the agent
 * hides LGMS behind the experimental profile. So the card carries the
 * approved copy, and the backend catalog entry should take it too (see
 * dataset-metadata/lgms.ts).
 */
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DatasetDetails, DatasetInfo } from "@/src/entities/dataset";
import { DATASET_CARDS } from "@/app/constants/datasets";

import { DatasetInfoModal } from "../DatasetInfoModal";

const LGMS_DATASET_ID = 12;

function renderModal(
  dataset: DatasetInfo | DatasetDetails,
  props: Partial<ComponentProps<typeof DatasetInfoModal>> = {}
) {
  render(
    <ChakraProvider value={defaultSystem}>
      <DatasetInfoModal
        isOpen
        onClose={() => {}}
        dataset={dataset}
        {...props}
      />
    </ChakraProvider>
  );
}

const lgmsCard = DATASET_CARDS.find((c) => c.dataset_id === LGMS_DATASET_ID);

describe("DatasetInfoModal", () => {
  it("renders no Methodology section for a dataset that declares none", () => {
    renderModal({
      dataset_id: 1,
      dataset_name: "Some dataset",
      tile_url: "",
      description: "A description",
      cautions: "A caution",
    });

    expect(screen.queryByText("Methodology")).toBeNull();
    expect(screen.getByText("Cautions")).toBeTruthy();
  });

  it("keeps the Methodology section for a dataset that declares one", () => {
    renderModal({
      dataset_id: 1,
      dataset_name: "Some dataset",
      tile_url: "",
      description: "A description",
      methodology: "How it was built",
    });

    expect(screen.getByText("Methodology")).toBeTruthy();
  });

  it("renders the summary as a lede when the dataset declares one", () => {
    renderModal({
      dataset_id: 1,
      dataset_name: "Some dataset",
      tile_url: "",
      summary: "A one-line summary",
      description: "A description",
    });

    expect(screen.getByText("A one-line summary")).toBeTruthy();
  });

  it("renders no lede when the dataset has no summary", () => {
    renderModal({
      dataset_id: 1,
      dataset_name: "Some dataset",
      tile_url: "",
      description: "A description",
    });

    expect(screen.queryByText("A one-line summary")).toBeNull();
  });
});

describe("the LGMS catalog card", () => {
  it("carries the approved copy the panel renders", () => {
    expect(lgmsCard?.summary).toBeTruthy();
    expect(lgmsCard?.description).toBeTruthy();
    expect(lgmsCard?.cautions).toBeTruthy();
    expect(lgmsCard?.citation).toBeTruthy();
  });

  it("opens with the summary lede", () => {
    renderModal(lgmsCard!);

    expect(screen.getByText(lgmsCard?.summary as string)).toBeTruthy();
  });

  it("declares no methodology, matching David's entry", () => {
    expect(lgmsCard?.methodology).toBeFalsy();
  });

  it("opens with Description, Cautions and Citation but no Methodology", () => {
    renderModal(lgmsCard!);

    expect(screen.getByText("Description")).toBeTruthy();
    expect(screen.getByText("Cautions")).toBeTruthy();
    expect(screen.getByText("Citation")).toBeTruthy();
    expect(screen.queryByText("Methodology")).toBeNull();
  });

  it("renders the citation sources as links", () => {
    renderModal(lgmsCard!);

    const hrefs = [...document.querySelectorAll("a")].map((a) =>
      a.getAttribute("href")
    );

    expect(hrefs).toContain(
      "https://www.researchsquare.com/article/rs-10244608/v1"
    );
    expect(hrefs).toContain(
      "https://www.nature.com/articles/s41558-026-02558-4"
    );
  });
});

describe("links in catalog prose", () => {
  /**
   * The catalog writes source links as markdown, both in David's LGMS sources
   * and in older entries like tree_cover.yml. Without an `a` renderer they
   * come out the same colour as body text with no underline, and clicking one
   * navigates the app away in the same tab, losing chat state.
   */
  it("opens a source in a new tab without leaking the referrer", () => {
    renderModal({
      dataset_id: 1,
      dataset_name: "Some dataset",
      tile_url: "",
      description: "A description",
      citation:
        "Hansen et al. ([https://doi.org/10.1126/science.1244693](https://doi.org/10.1126/science.1244693))",
    });

    const link = screen.getByRole("link", {
      name: "https://doi.org/10.1126/science.1244693",
    });

    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.getAttribute("rel")).toContain("noreferrer");
  });

  it("gives the LGMS sources the same treatment", () => {
    renderModal(lgmsCard!);

    const links = [...document.querySelectorAll("a")];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
    }
  });
});

describe("the header and facts row", () => {
  const dataset: DatasetDetails = {
    dataset_name: "Tree cover loss",
    summary: "Annual maps of tree cover removal",
    description: "A description",
    resolution: "30 m",
    cadence: "annual",
    geographic_coverage: "global",
    provider: "UMD",
  };

  it("shows each fact under its label", () => {
    renderModal(dataset);

    const facts = document.querySelector("dl");
    expect(facts?.textContent).toBe(
      "Resolution30 mUpdatedannualCoverageglobalProviderUMD"
    );
  });

  it("leaves out the facts a dataset does not declare", () => {
    renderModal({ dataset_name: "Sparse", provider: "WRI" });

    expect(screen.getByText("Provider")).toBeTruthy();
    expect(screen.queryByText("Resolution")).toBeNull();
    expect(screen.queryByText("Updated")).toBeNull();
  });

  it("has no facts row when a dataset declares no facts", () => {
    renderModal({ dataset_name: "Bare", description: "A description" });

    expect(document.querySelector("dl")).toBeNull();
  });

  it("shows the card image beside the name", () => {
    renderModal(dataset, { img: "/tcl.webp" });

    expect(document.querySelector('img[src="/tcl.webp"]')).not.toBeNull();
  });

  it.each([
    ["the catalog or chat", {}, "DATA"],
    ["the legend", { onMap: {} }, "DATA · On the map"],
  ])("reads %s's eyebrow", (_, props, eyebrow) => {
    renderModal(dataset, props);
    expect(screen.getByText(eyebrow)).toBeTruthy();
  });

  it("puts the legend row's note first, as On this map", () => {
    renderModal(dataset, {
      onMap: { note: "Loss is restricted to natural forest." },
    });

    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings).toEqual(["Tree cover loss", "On this map", "Description"]);
    expect(
      screen.getByText("Loss is restricted to natural forest.")
    ).toBeTruthy();
  });
});

describe("Copy citation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("copies the citation as plain text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });

    renderModal({
      dataset_name: "Some dataset",
      citation:
        "Hansen et al. 2013. *Science* 342. Data: [https://example.org/data](https://example.org/data)",
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy citation" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(
      "Hansen et al. 2013. Science 342. Data: https://example.org/data"
    );
  });

  it("keeps the URL of a link whose text is a name", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });

    renderModal({
      dataset_name: "Some dataset",
      citation:
        "Maps based on [GLAD land cover](https://example.org/glad) and [https://doi.org/10.1/x](https://doi.org/10.1/x).",
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy citation" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(
      "Maps based on GLAD land cover (https://example.org/glad) and https://doi.org/10.1/x."
    );
  });

  it("is only offered with a citation", () => {
    renderModal({ dataset_name: "Some dataset", description: "A description" });

    expect(screen.queryByRole("button", { name: "Copy citation" })).toBeNull();
  });
});
