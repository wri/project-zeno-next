import { describe, it, expect } from "vitest";
import {
  familyForLang,
  speechLangForLocale,
  labelForLang,
  nativeNameForLang,
  VOICE_LANGUAGE_CODES,
} from "../speechLang";

describe("speechLangForLocale", () => {
  it.each([
    ["en", "en-US"],
    ["es", "es-ES"],
    ["fr", "fr-FR"],
    ["pt", "pt-BR"],
    ["id", "id-ID"],
    ["zh", "zh-CN"],
  ] as const)("region-qualifies %s as %s", (locale, expected) => {
    expect(speechLangForLocale(locale, [])).toBe(expected);
  });

  it("keeps the browser's region when it is the same language", () => {
    expect(speechLangForLocale("pt", ["pt-PT"])).toBe("pt-PT");
    expect(speechLangForLocale("en", ["de-DE", "en-GB"])).toBe("en-GB");
    expect(speechLangForLocale("fr", ["fr-CA"])).toBe("fr-CA");
  });

  it("ignores browser languages that differ from the UI locale", () => {
    expect(speechLangForLocale("es", ["pt-PT", "en-GB"])).toBe("es-ES");
  });

  it("ignores a bare browser tag with no region", () => {
    expect(speechLangForLocale("pt", ["pt"])).toBe("pt-BR");
  });

  it("uses zh-CN for Chinese whatever the browser's script tag", () => {
    expect(speechLangForLocale("zh", ["zh-Hans-CN"])).toBe("zh-CN");
  });
});

describe("VOICE_LANGUAGE_CODES", () => {
  it("has 39 unique BCP-47 codes", () => {
    expect(VOICE_LANGUAGE_CODES).toHaveLength(39);
    expect(new Set(VOICE_LANGUAGE_CODES).size).toBe(39);
  });
});

describe("familyForLang", () => {
  it("finds the family that offers a code", () => {
    expect(familyForLang("es-419")?.base).toBe("Spanish");
    expect(familyForLang("it-IT")?.base).toBe("Italian");
  });

  it("falls back to the family of the language subtag for a region it lacks", () => {
    expect(familyForLang("fr-CA")?.base).toBe("French");
    expect(familyForLang("en-AU")?.base).toBe("English");
  });

  it("is undefined for a language outside the catalogue", () => {
    expect(familyForLang("xx-YY")).toBeUndefined();
  });
});

describe("labelForLang", () => {
  it.each([
    ["en-US", "English (US)"],
    ["pt-BR", "Português (Brasil)"],
    ["es-ES", "Español (España)"],
    ["zh-CN", "中文 (简体)"],
    ["fr-FR", "Français"],
    ["it-IT", "Italiano"],
  ])("names %s in its own language as %s", (code, label) => {
    expect(labelForLang(code)).toBe(label);
  });

  it("names a browser region the catalogue lacks after its family", () => {
    expect(labelForLang("fr-CA")).toBe("Français (CA)");
    expect(labelForLang("en-au")).toBe("English (AU)");
  });

  it("falls back to the raw tag for an unknown language", () => {
    expect(labelForLang("xx-YY")).toBe("xx-YY");
  });
});

describe("nativeNameForLang", () => {
  it("names the language without its region", () => {
    expect(nativeNameForLang("es-419")).toBe("Español");
    expect(nativeNameForLang("fr-CA")).toBe("Français");
  });

  it("falls back to the raw tag for an unknown language", () => {
    expect(nativeNameForLang("xx-YY")).toBe("xx-YY");
  });
});
