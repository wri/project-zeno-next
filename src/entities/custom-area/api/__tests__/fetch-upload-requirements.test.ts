import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/src/shared/api/api-client";
import { fetchUploadRequirements } from "../fetch-upload-requirements";

const mockedFetch = vi.mocked(apiFetch);

describe("fetchUploadRequirements", () => {
  beforeEach(() => mockedFetch.mockReset());

  it("reads the published rules into what the dialog uses", async () => {
    mockedFetch.mockResolvedValue(
      Response.json({
        formats: [
          { label: "CSV", extensions: [".csv"], note: "English only." },
          { label: "GeoJSON", extensions: [".geojson", ".json"], note: "" },
        ],
        max_file_bytes: 5 * 1024 * 1024,
        max_uncompressed_bytes: 200 * 1024 * 1024,
        max_areas: 500,
        max_area_km2: 10000,
        min_area_km2: null,
        buffer: null,
        name_fallback: "<file name> <n>",
      })
    );

    await expect(fetchUploadRequirements()).resolves.toEqual({
      extensions: [".csv", ".geojson", ".json"],
      maxFileBytes: 5 * 1024 * 1024,
      maxFileMb: 5,
      maxAreas: 500,
      maxAreaKm2: 10000,
    });
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/custom_areas/upload/requirements",
      { signal: undefined }
    );
  });

  it("fails on a response that isn't the published rules", async () => {
    mockedFetch.mockResolvedValue(
      Response.json({ formats: [], max_file_bytes: "10 MB" })
    );
    await expect(fetchUploadRequirements()).rejects.toThrow();
  });

  it("fails when the rules can't be loaded", async () => {
    mockedFetch.mockResolvedValue(new Response(null, { status: 503 }));
    await expect(fetchUploadRequirements()).rejects.toThrow(/503/);
  });
});
