import { describe, expect, it } from "vitest";

import { bullets, link, numbered, paragraphs } from "../markdown";

describe("markdown helpers", () => {
  it.each([
    ["paragraphs", paragraphs(["a", "b"]), "a\n\nb"],
    ["bullets", bullets(["a", "b"]), "- a\n- b"],
    ["numbered", numbered(["a", "b"]), "1. a\n2. b"],
    [
      "link",
      link("https://example.org"),
      "[https://example.org](https://example.org)",
    ],
  ])("%s", (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });
});
