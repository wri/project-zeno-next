// @vitest-environment happy-dom
/**
 * The caption that says where an output came from (PZB-1738): "SOURCE:
 * <dataset>" for a direct data query, "AI-ASSISTED" otherwise. A surface
 * that does not know the dataset shows "SOURCE DATA", never a guessed name.
 * The name opens the dataset's metadata when the catalog has a card for it.
 */
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { TREE_COVER_LOSS_DATASET_ID } from "@/app/constants/datasets";

import InsightCaption from "../InsightCaption";

const renderCaption = (props: ComponentProps<typeof InsightCaption>) =>
  render(
    <ChakraProvider value={defaultSystem}>
      <InsightCaption {...props} />
    </ChakraProvider>
  );

const openTooltip = async (learnMoreLabel: string) => {
  fireEvent.pointerMove(screen.getByLabelText(learnMoreLabel), {
    pointerType: "mouse",
  });
  return screen.findByRole("tooltip");
};

const tcl = { id: TREE_COVER_LOSS_DATASET_ID, name: "Tree cover loss" };

describe("InsightCaption", () => {
  it("names the dataset of a curated output as a button, full name on hover", () => {
    const { container } = renderCaption({ curated: true, dataset: tcl });

    expect(container.textContent).toBe("SOURCE: Tree cover loss · Learn more");
    const name = screen.getByRole("button", { name: "Tree cover loss" });
    // A long name truncates, so the full name is in the title.
    expect(name.getAttribute("title")).toBe("Tree cover loss");
    expect(name.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("opens the dataset's metadata from the name", async () => {
    renderCaption({ curated: true, dataset: tcl });

    // A closed modal mounts nothing.
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tree cover loss" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Tree cover loss");
  });

  it("does not pass the name's click on to a clickable host", () => {
    const onHostClick = vi.fn();
    render(
      <ChakraProvider value={defaultSystem}>
        <div onClick={onHostClick}>
          <InsightCaption curated dataset={tcl} />
        </div>
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Tree cover loss" }));
    expect(onHostClick).not.toHaveBeenCalled();
  });

  it("says where the figures came from and how to see the metadata", async () => {
    renderCaption({ curated: true, dataset: tcl });

    const tooltip = await openTooltip("Learn more about source data");
    expect(tooltip.textContent).toContain("SOURCE DATA");
    expect(tooltip.textContent).toContain(
      "The charts and figures come straight from Tree cover loss through a direct data query. No AI model made them. Select the dataset name to see how the data was made."
    );
  });

  it("shows the name as plain text when the dataset has no recorded id", async () => {
    const { container } = renderCaption({
      curated: true,
      dataset: { name: "Tree cover loss" },
    });

    expect(container.textContent).toBe("SOURCE: Tree cover loss · Learn more");
    const name = screen.getByText("Tree cover loss");
    expect(name.closest("a, button")).toBeNull();
    // Nothing to select, so the note does not ask for it.
    const tooltip = await openTooltip("Learn more about source data");
    expect(tooltip.textContent).toContain("No AI model made them.");
    expect(tooltip.textContent).not.toContain("Select the dataset name");
  });

  it("shows the name as plain text, and logs it, when the catalog has no card", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderCaption({ curated: true, dataset: { id: 9999, name: "New data" } });

    expect(screen.getByText("New data").closest("a, button")).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("no catalog card for dataset 9999")
    );
    warn.mockRestore();
  });

  it("shows SOURCE DATA, not a guessed name, when the dataset is unknown", async () => {
    const { container } = renderCaption({ curated: true });

    expect(container.textContent).toBe("SOURCE DATA · Learn more");
    expect(screen.queryByRole("button")).toBeNull();
    const tooltip = await openTooltip("Learn more about source data");
    expect(tooltip.textContent).toContain(
      "come straight from the source data through a direct data query"
    );
  });

  it("treats an empty dataset name as unknown, in the label and the note", async () => {
    const { container } = renderCaption({
      curated: true,
      dataset: { id: TREE_COVER_LOSS_DATASET_ID, name: "" },
    });

    expect(container.textContent).toBe("SOURCE DATA · Learn more");
    const tooltip = await openTooltip("Learn more about source data");
    expect(tooltip.textContent).toContain(
      "come straight from the source data through a direct data query"
    );
  });

  it("drops Learn more for a badge", () => {
    const { container } = renderCaption({
      curated: true,
      showLearnMore: false,
    });

    expect(container.textContent).toBe("SOURCE DATA");
  });

  it("keeps AI-ASSISTED and its disclaimer, with no dataset name or link", async () => {
    const { container } = renderCaption({ dataset: tcl });

    expect(container.textContent).toBe("AI-ASSISTED · Learn more");
    expect(screen.queryByRole("button")).toBeNull();
    const tooltip = await openTooltip("Learn more about AI-assisted analysis");
    expect(tooltip.textContent).toContain("AI models may produce incomplete");
  });
});
