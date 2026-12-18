// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import { apiFetch } from "@/src/shared/api/api-client";
import useMapStore from "@/app/store/mapStore";
import { useSelectionStore } from "@/src/features/analysis";
import { toaster } from "@/src/shared/ui/toaster";
import { queryClientWithRequirements } from "@/src/entities/custom-area/__tests__/fixtures";
import UploadAreaDialog from "../UploadAreaDialog";

const mockedFetch = vi.mocked(apiFetch);

const ring = (x: number) => [
  [
    [x, 10],
    [x, 10.5],
    [x + 0.5, 10.5],
    [x + 0.5, 10],
    [x, 10],
  ],
];

function renderDialog() {
  render(
    <QueryClientProvider client={queryClientWithRequirements()}>
      <ChakraProvider value={defaultSystem}>
        <UploadAreaDialog />
      </ChakraProvider>
    </QueryClientProvider>
  );
}

describe("UploadAreaDialog (map)", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    vi.mocked(toaster.create).mockClear();
    useMapStore.setState({ dialogVisible: true, layers: [] });
    useSelectionStore.getState().clear();
  });

  // Regression: GeoJSON used to be parsed in the browser, and a
  // MultiPolygon-only file was refused or split. It now goes to the upload
  // endpoint like every format, and the one area it creates is fetched and
  // put on the map as the analysis selection.
  it("uploads GeoJSON to the upload endpoint and draws the one area it creates", async () => {
    const geometries = [
      { type: "MultiPolygon", coordinates: [ring(30), ring(31)] },
    ];
    mockedFetch.mockImplementation(async (path) =>
      path === "/api/custom_areas/upload"
        ? new Response(
            JSON.stringify({
              upload_batch_id: "b1",
              areas: [{ id: "a1", name: "Hidden Valley" }],
            }),
            { status: 200 }
          )
        : new Response(
            JSON.stringify({
              id: "a1",
              user_id: "u1",
              name: "Hidden Valley",
              geometries,
              created_at: "",
              updated_at: "",
            }),
            { status: 200 }
          )
    );
    renderDialog();

    fireEvent.change(screen.getByLabelText("Area file"), {
      target: { files: [new File(["{}"], "area.geojson")] },
    });
    await screen.findByText(/area\.geojson/);
    fireEvent.click(screen.getByRole("button", { name: /upload$/i }));

    await waitFor(() =>
      expect(useMapStore.getState().layers.map((l) => l.id)).toContain("a1")
    );
    expect(mockedFetch.mock.calls.map(([path]) => path)).toEqual([
      "/api/custom_areas/upload",
      "/api/custom_areas/a1",
    ]);
    expect(useMapStore.getState().dialogVisible).toBe(false);
    // Selected for analysis, so the chat nudges as for a boundary click.
    expect(useSelectionStore.getState().selection?.srcId).toBe("a1");
  });

  it("lists several uploaded areas without drawing them", async () => {
    mockedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          upload_batch_id: "b1",
          areas: [
            { id: "a1", name: "North" },
            { id: "a2", name: "South" },
          ],
        }),
        { status: 200 }
      )
    );
    renderDialog();

    fireEvent.change(screen.getByLabelText("Area file"), {
      target: { files: [new File(["{}"], "areas.geojson")] },
    });
    await screen.findByText(/areas\.geojson/);
    fireEvent.click(screen.getByRole("button", { name: /upload$/i }));

    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: "2 areas uploaded" })
      )
    );
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(useMapStore.getState().layers).toEqual([]);
  });

  it("lists the one uploaded area when it can't be fetched", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockedFetch.mockImplementation(async (path) =>
      path === "/api/custom_areas/upload"
        ? new Response(
            JSON.stringify({
              upload_batch_id: "b1",
              areas: [{ id: "a1", name: "Hidden Valley" }],
            }),
            { status: 200 }
          )
        : new Response("{}", { status: 500 })
    );
    renderDialog();

    fireEvent.change(screen.getByLabelText("Area file"), {
      target: { files: [new File(["{}"], "area.geojson")] },
    });
    await screen.findByText(/area\.geojson/);
    fireEvent.click(screen.getByRole("button", { name: /upload$/i }));

    try {
      await waitFor(() =>
        expect(toaster.create).toHaveBeenCalledWith(
          expect.objectContaining({ title: "1 area uploaded" })
        )
      );
      expect(useMapStore.getState().layers).toEqual([]);
    } finally {
      consoleError.mockRestore();
    }
  });
});
