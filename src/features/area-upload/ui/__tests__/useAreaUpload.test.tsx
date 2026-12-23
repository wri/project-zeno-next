// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { useAreaUpload } from "../useAreaUpload";
import { queryClientWithRequirements } from "@/src/entities/custom-area/__tests__/fixtures";
import { fileOfSize, geoJsonFile, jsonResponse } from "./fixtures";

const mockedFetch = vi.mocked(apiFetch);

function setup(queryClient = queryClientWithRequirements()) {
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useAreaUpload(), { wrapper });
  return { ...hook, invalidate };
}

describe("useAreaUpload", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it("selects a valid GeoJSON file", () => {
    const { result } = setup();
    act(() => result.current.selectFile(geoJsonFile()));
    expect(result.current.file?.name).toBe("area.geojson");
    expect(result.current.error).toBeNull();
  });

  it("ignores a file picked before the rules have loaded", () => {
    mockedFetch.mockReturnValue(new Promise<Response>(() => {}));
    const { result } = setup(
      new QueryClient({ defaultOptions: { queries: { retry: false } } })
    );
    act(() => result.current.selectFile(geoJsonFile()));
    expect(result.current.file).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("rejects an invalid file with the shared validator's message", () => {
    const { result } = setup();
    act(() => result.current.selectFile(fileOfSize("areas.kml", 10)));
    expect(result.current.file).toBeNull();
    expect(result.current.error).toEqual({
      message: {
        key: "areaUpload.error.unsupportedType",
        values: { types: ".csv, .zip, .geojson, .json" },
      },
      details: [],
    });
  });

  it.each(["area.geojson", "area.json", "areas.csv", "areas.zip"])(
    "sends %s as multipart to the upload endpoint",
    async (name) => {
      mockedFetch.mockResolvedValue(
        jsonResponse(200, { upload_batch_id: "b1", areas: [] })
      );
      const { result } = setup();
      act(() => result.current.selectFile(fileOfSize(name, 10)));
      await act(async () => {
        await result.current.upload();
      });

      expect(mockedFetch).toHaveBeenCalledTimes(1);
      const [path, init] = mockedFetch.mock.calls[0];
      expect(path).toBe("/api/custom_areas/upload");
      expect(init?.method).toBe("POST");
      expect(((init?.body as FormData).get("file") as File).name).toBe(name);
    }
  );

  it.each([
    ["one area", [{ id: "a1", name: "Hidden Valley" }]],
    [
      "several areas",
      [
        { id: "a1", name: "North" },
        { id: "a2", name: "South" },
      ],
    ],
  ])("returns %s and refreshes the areas list", async (_, areas) => {
    mockedFetch.mockResolvedValue(
      jsonResponse(200, { upload_batch_id: "b1", areas })
    );
    const { result, invalidate } = setup();
    act(() => result.current.selectFile(geoJsonFile()));

    let uploaded;
    await act(async () => {
      uploaded = await result.current.upload();
    });

    expect(uploaded).toEqual(areas);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["userAois"] });
    expect(result.current.file).toBeNull();
  });

  it("shows every backend row error and returns to the drop zone", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(422, { detail: { errors: ["row 2: geom is empty"] } })
    );
    const { result } = setup();
    act(() => result.current.selectFile(fileOfSize("areas.csv", 10)));

    let uploaded;
    await act(async () => {
      uploaded = await result.current.upload();
    });

    expect(uploaded).toBeUndefined();
    expect(result.current.file).toBeNull();
    expect(result.current.error).toEqual({
      message: { key: "areaUpload.error.fixRows" },
      details: ["row 2: geom is empty"],
    });
  });

  it.each([
    // The backend's own sentence for a refused file stays as sent.
    [
      jsonResponse(413, { detail: "file too large for this endpoint" }),
      "File too large for this endpoint",
    ],
    // Anything else gets the catalog's generic line.
    [jsonResponse(500, {}), { key: "areaUpload.error.uploadFailed" }],
  ])("words a %# failed upload", async (response, message) => {
    mockedFetch.mockResolvedValue(response);
    const { result } = setup();
    act(() => result.current.selectFile(fileOfSize("areas.csv", 10)));
    await act(async () => {
      await result.current.upload();
    });
    expect(result.current.error).toEqual({ message, details: [] });
  });

  it("ignores a second upload and clear while one is in flight", async () => {
    let respond!: (response: Response) => void;
    mockedFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve;
      })
    );
    const { result } = setup();
    act(() => result.current.selectFile(fileOfSize("areas.csv", 10)));

    let first!: Promise<unknown>;
    act(() => {
      first = result.current.upload();
    });
    await waitFor(() => expect(result.current.isUploading).toBe(true));

    let second;
    await act(async () => {
      second = await result.current.upload();
    });
    act(() => result.current.clear());

    expect(second).toBeUndefined();
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(result.current.file?.name).toBe("areas.csv");

    await act(async () => {
      respond(jsonResponse(200, { upload_batch_id: "b1", areas: [] }));
      await first;
    });
    expect(result.current.isUploading).toBe(false);
  });
});
