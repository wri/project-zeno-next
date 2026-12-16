// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import {
  DATASET_CARD_BY_ID,
  TREE_COVER_LOSS_DATASET_ID,
} from "@/app/constants/datasets";
import { datasetCardInfo } from "@/app/utils/datasetCardInfo";

import { LayerEntry } from "../LayerEntry";
import { LegendInfoButton } from "../LegendInfoButton";

const card = DATASET_CARD_BY_ID[TREE_COVER_LOSS_DATASET_ID];

const renderInChakra = (ui: ReactNode) =>
  render(<ChakraProvider value={defaultSystem}>{ui}</ChakraProvider>);

describe("LegendInfoButton", () => {
  it("opens a dataset row's full metadata, marked as on the map", async () => {
    renderInChakra(
      <LegendInfoButton
        entry={{
          title: "Tree cover loss",
          info: { kind: "dataset", card: datasetCardInfo(card) },
        }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "About Tree cover loss" })
    );

    expect(await screen.findByText("DATA · On the map")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: card.dataset_name })
    ).toBeTruthy();
    expect(screen.getByText("Resolution")).toBeTruthy();
    expect(screen.queryByText("Layer information")).toBeNull();
  });

  it("shows a context row's info as the On this map note", async () => {
    renderInChakra(
      <LegendInfoButton
        entry={{
          title: "SBTN Natural forest (2020)",
          info: {
            kind: "dataset",
            card: datasetCardInfo(DATASET_CARD_BY_ID[3]),
            note: "Tree cover loss is restricted to natural forest.",
          },
        }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "About SBTN Natural forest (2020)" })
    );

    expect(await screen.findByText("On this map")).toBeTruthy();
    expect(
      screen.getByText("Tree cover loss is restricted to natural forest.")
    ).toBeTruthy();
  });

  it("keeps the popover for a row with no dataset card", async () => {
    renderInChakra(
      <LegendInfoButton
        entry={{
          title: "Logging concessions",
          info: { kind: "text", text: "Concessions granted for logging." },
        }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "About Logging concessions" })
    );

    expect(await screen.findByText("Layer information")).toBeTruthy();
    expect(screen.getByText("Concessions granted for logging.")).toBeTruthy();
  });

  it("renders nothing for a row with no info", () => {
    renderInChakra(<LegendInfoButton entry={{ title: "Nothing" }} />);

    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("LayerEntry", () => {
  it("opens its dataset card's metadata from the info button", async () => {
    renderInChakra(
      <LayerEntry
        id="tcl"
        title="Tree cover loss (2001-2025)"
        opacity={80}
        symbology={null}
        info={{ kind: "dataset", card: datasetCardInfo(card) }}
        onLayerAction={() => {}}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "About Tree cover loss (2001-2025)" })
    );

    expect(
      await screen.findByRole("heading", { name: card.dataset_name })
    ).toBeTruthy();
  });
});
