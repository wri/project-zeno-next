import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/src/shared/lib/i18n";
import {
  countLabel,
  formatCount,
  formatNumber,
  formatSigned,
} from "../number-format";

describe("formatSigned", () => {
  it("rounds to two significant digits at every magnitude", () => {
    // A global or country-scale flux lands in the thousands of Mt …
    expect(formatSigned(12345.6)).toBe("+12,000");
    expect(formatSigned(1694.325)).toBe("+1,700");
    expect(formatSigned(843.7)).toBe("+840");
    // … a state in the tens, a district under one.
    expect(formatSigned(15.3)).toBe("+15");
    expect(formatSigned(3.84)).toBe("+3.8");
    expect(formatSigned(0.0123)).toBe("+0.012");
  });

  it("always prints the sign, including on zero and sub-integer sinks", () => {
    expect(formatSigned(0)).toBe("+0");
    expect(formatSigned(-843.7)).toBe("-840");
    // Under the old integer-only rounding this printed as "-0".
    expect(formatSigned(-0.3)).toBe("-0.3");
  });
});

describe("formatCount", () => {
  it.each([
    [0, "0"],
    [312, "312"],
    [1400, "1,400"],
    [1234567, "1,234,567"],
  ])("%d is %s", (n, expected) => {
    expect(formatCount(n)).toBe(expected);
  });
});

describe("countLabel", () => {
  it.each([
    [0, "0 users"],
    [1, "1 user"],
    [312, "312 users"],
    [1400, "1,400 users"],
  ])("%d is %s", (n, expected) => {
    expect(countLabel(n, "user", "users")).toBe(expected);
  });

  it("defaults the plural to the singular plus s", () => {
    expect(countLabel(1, "user")).toBe("1 user");
    expect(countLabel(1400, "user")).toBe("1,400 users");
  });
});

describe("in the language on show", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it.each([
    ["en", "1,234,567.5", "+1,700"],
    ["fr", "1\u202f234\u202f567,5", "+1\u202f700"],
    ["pt", "1.234.567,5", "+1.700"],
    ["zh", "1,234,567.5", "+1,700"],
  ])("separates numbers as %s does", async (locale, number, flux) => {
    await i18n.changeLanguage(locale);
    expect(formatNumber(1234567.5)).toBe(number);
    expect(formatSigned(1694.325)).toBe(flux);
  });

  it("keeps the admin counts in English", async () => {
    await i18n.changeLanguage("fr");
    expect(formatCount(1400)).toBe("1,400");
  });
});
