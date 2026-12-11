import { describe, expect, it } from "vitest";

import { showsWorking } from "../shows-working";

describe("showsWorking", () => {
  it("is true for a chart with recorded AI-written code", () => {
    expect(showsWorking({ generation: { codeact_parts: [] } })).toBe(true);
  });

  it("is false for a curated chart, which records no generation", () => {
    expect(showsWorking({ generation: undefined })).toBe(false);
  });
});
