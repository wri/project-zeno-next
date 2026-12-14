// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BOUNDARY_LAYER_INFO } from "@/app/utils/boundaryLayerInfo";

import { Legend } from "../Legend";
import type { LegendBoundary } from "../useLegendHook";

function renderLegend(boundary: LegendBoundary) {
  render(
    <ChakraProvider value={defaultSystem}>
      <Legend layers={[]} boundary={boundary} />
    </ChakraProvider>
  );
}

describe("Legend — boundary pill", () => {
  it("opens the boundary layer's text from the pill's info button", async () => {
    renderLegend({
      title: "Protected Areas",
      info: { kind: "dataset", card: BOUNDARY_LAYER_INFO.WDPA! },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "About Protected Areas" })
    );

    expect(await screen.findByText("DATA · On the map")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Protected Areas" })
    ).toBeTruthy();
    expect(screen.getByText("Cautions")).toBeTruthy();
  });

  it("has no info button when the layer has no text (GADM)", () => {
    renderLegend({ title: "Administrative Areas" });

    expect(screen.getByText("Administrative Areas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^About/ })).toBeNull();
  });
});
