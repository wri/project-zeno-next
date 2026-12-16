import { describe, expect, it, vi } from "vitest";

import { englishText } from "@/src/shared/lib/i18n";
import { validateAreaFile } from "../validate-area-file";

function fileOfSize(name: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name);
}

// The rejection as an English reader sees it.
const errorText = (file: File) => {
  const problem = validateAreaFile(file);
  return problem && englishText(problem);
};

describe("validateAreaFile", () => {
  it.each(["area.geojson", "area.json", "areas.csv", "AREAS.ZIP"])(
    "accepts %s without reading its contents",
    (name) => {
      const file = fileOfSize(name, 10);
      const text = vi.spyOn(file, "text");
      expect(validateAreaFile(file)).toBeNull();
      // The backend validates the contents of every format.
      expect(text).not.toHaveBeenCalled();
    }
  );

  it("rejects unsupported file extensions", () => {
    expect(errorText(fileOfSize("areas.kml", 10))).toBe(
      "Only .geojson, .json, .csv, .zip files are supported"
    );
  });

  it("allows every format up to 10 MB", () => {
    expect(
      validateAreaFile(fileOfSize("area.geojson", 10 * 1024 * 1024))
    ).toBeNull();
    expect(errorText(fileOfSize("area.geojson", 10 * 1024 * 1024 + 1))).toBe(
      "File size exceeds 10MB limit"
    );
  });

  it.each(["empty.geojson", "areas.csv"])("rejects an empty %s", (name) => {
    expect(errorText(fileOfSize(name, 0))).toBe("File is empty");
  });
});
