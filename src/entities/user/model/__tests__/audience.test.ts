import { describe, expect, it } from "vitest";
import { audienceOf } from "../audience";

describe("audienceOf", () => {
  it.each([
    ["ana@wri.org", "internal"],
    ["ana@WRI.ORG", "internal"],
    ["ana@wriconsultant.org", "internal"],
    ["ana@developmentseed.org", "internal"],
    ["ana@india.wri.org", "internal"],
    ["ana@notwri.org", "external"],
    ["ana@wri.org.evil.com", "external"],
    ["ana@gmail.com", "external"],
    ["", "external"],
  ] as const)("%s is %s", (email, audience) => {
    expect(audienceOf(email)).toBe(audience);
  });
});
