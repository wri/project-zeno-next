import { describe, expect, it } from "vitest";
import { canDictate } from "../dictationSupport";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const OPERA = `${CHROME} OPR/115.0.0.0`;

describe("canDictate", () => {
  it("is true where the API exists", () => {
    expect(canDictate(true, CHROME, false)).toBe(true);
  });

  it("is false without the API", () => {
    expect(canDictate(false, CHROME, false)).toBe(false);
  });

  it("is false in Opera, which names itself with OPR/", () => {
    expect(canDictate(true, OPERA, false)).toBe(false);
  });

  it("is false in Brave, which exposes navigator.brave", () => {
    expect(canDictate(true, CHROME, true)).toBe(false);
  });
});
