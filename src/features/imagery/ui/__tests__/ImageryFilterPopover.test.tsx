// @vitest-environment happy-dom
import { Button, ChakraProvider } from "@chakra-ui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ImageryFilterPopover } from "../ImageryFilterPopover";
import { EDIT_ADDS_CAPTURE_NOTE } from "../../model/status-copy";
import type { Sentinel2Request } from "../../model/request";
import system from "@/src/shared/ui/theme";

const request: Sentinel2Request = {
  aois: [{ source: "gadm", srcId: "PER.11.3_1" }],
  aoiNames: ["Paracas"],
  targetDate: "2026-06-15",
  windowDays: 7,
  maxCloudCover: 20,
  maxItems: 50,
  sort: "cloud",
};

describe("ImageryFilterPopover", () => {
  it("says that Edit adds a capture and keeps the current one", async () => {
    render(
      <ChakraProvider value={system}>
        <ImageryFilterPopover
          request={request}
          onApply={vi.fn()}
          preview={() => new Promise(() => {})}
        >
          <Button>Edit</Button>
        </ImageryFilterPopover>
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    expect(await screen.findByText(EDIT_ADDS_CAPTURE_NOTE)).toBeDefined();
    expect(EDIT_ADDS_CAPTURE_NOTE).toBe(
      "Adds a new capture. The current one stays in the list."
    );
  });
});
