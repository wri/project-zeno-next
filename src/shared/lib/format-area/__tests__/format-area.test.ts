import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/src/shared/lib/i18n";
import { formatArea } from "../format-area";

describe("formatArea", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it.each([
    ["en", "0.0005", "0.15", "15.7", "1,235"],
    ["fr", "0,0005", "0,15", "15,7", "1\u202f235"],
    ["zh", "0.0005", "0.15", "15.7", "1,235"],
  ])(
    "keeps the decimals each size needs in %s",
    async (locale, tiny, small, medium, large) => {
      await i18n.changeLanguage(locale);
      expect(formatArea(0.0005)).toBe(tiny);
      expect(formatArea(0.154)).toBe(small);
      expect(formatArea(15.67)).toBe(medium);
      expect(formatArea(1234.6)).toBe(large);
    }
  );
});
