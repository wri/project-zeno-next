import { describe, expect, it, vi } from "vitest";

import { englishText } from "@/src/shared/lib/i18n";
import type { UploadRequirements } from "../../model/upload-requirements";
import { validateAreaFile } from "../validate-area-file";

function fileOfSize(name: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name);
}

// Deliberately not the production values: every rule comes from here.
const requirements: UploadRequirements = {
  extensions: [".geojson", ".csv"],
  maxFileBytes: 2 * 1024 * 1024,
  maxFileMb: 2,
  maxAreas: 10,
  maxAreaKm2: 100,
};

// The rejection as an English reader sees it.
const errorText = (file: File) => {
  const problem = validateAreaFile(file, requirements);
  return problem && englishText(problem);
};

describe("validateAreaFile", () => {
  it.each(["area.geojson", "areas.csv", "AREAS.CSV"])(
    "accepts %s without reading its contents",
    (name) => {
      const file = fileOfSize(name, 10);
      const text = vi.spyOn(file, "text");
      expect(validateAreaFile(file, requirements)).toBeNull();
      // The backend validates the contents of every format.
      expect(text).not.toHaveBeenCalled();
    }
  );

  it("rejects an extension the requirements don't list", () => {
    expect(errorText(fileOfSize("areas.zip", 10))).toBe(
      "Only .geojson, .csv files are supported"
    );
  });

  it("allows files up to the published size", () => {
    expect(
      validateAreaFile(
        fileOfSize("area.geojson", 2 * 1024 * 1024),
        requirements
      )
    ).toBeNull();
    expect(errorText(fileOfSize("area.geojson", 2 * 1024 * 1024 + 1))).toBe(
      "File size exceeds 2MB limit"
    );
  });

  it.each(["empty.geojson", "areas.csv"])("rejects an empty %s", (name) => {
    expect(errorText(fileOfSize(name, 0))).toBe("File is empty");
  });
});
