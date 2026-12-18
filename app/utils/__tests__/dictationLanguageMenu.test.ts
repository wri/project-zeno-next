import { describe, expect, it } from "vitest";
import { LOCALES } from "@/src/shared/lib/i18n";
import {
  dictationMenuSections,
  searchDictationLanguages,
} from "../dictationLanguageMenu";
import { VOICE_LANGUAGE_FAMILIES } from "../speechLang";

const natives = (families: { native: string }[]) =>
  families.map((f) => f.native);

describe("dictationMenuSections", () => {
  it("suggests the current language, then the preferred one, as designed", () => {
    const { suggested, priority } = dictationMenuSections("en-US", "pt");
    expect(natives(suggested)).toEqual(["English", "Português"]);
    expect(natives(priority)).toEqual([
      "Bahasa Indonesia",
      "Español",
      "Français",
      "中文",
    ]);
  });

  it("lists the preferred language once when it is the current one", () => {
    const { suggested, priority } = dictationMenuSections("pt-PT", "pt");
    expect(natives(suggested)).toEqual(["Português"]);
    expect(priority).toHaveLength(5);
  });

  it("suggests only the current language when there is no preferred one", () => {
    const { suggested, priority } = dictationMenuSections("es-419", null);
    expect(natives(suggested)).toEqual(["Español"]);
    expect(natives(priority)).toEqual([
      "Bahasa Indonesia",
      "English",
      "Français",
      "Português",
      "中文",
    ]);
  });

  it("keeps all six app languages as priority when dictating in another", () => {
    const { suggested, priority } = dictationMenuSections("de-DE", "fr");
    expect(natives(suggested)).toEqual(["Deutsch", "Français"]);
    expect(natives(priority)).toEqual([
      "Bahasa Indonesia",
      "English",
      "Español",
      "Português",
      "中文",
    ]);
  });

  it("puts a browser region the catalogue lacks under its family", () => {
    expect(natives(dictationMenuSections("fr-CA", null).suggested)).toEqual([
      "Français",
    ]);
  });

  it("has a family for every app language", () => {
    for (const locale of LOCALES) {
      expect(
        VOICE_LANGUAGE_FAMILIES.filter((f) => f.locale === locale),
        locale
      ).toHaveLength(1);
    }
  });
});

describe("searchDictationLanguages", () => {
  it("lists every language A–Z by its own name with no query", () => {
    const all = searchDictationLanguages("  ");
    expect(all).toHaveLength(VOICE_LANGUAGE_FAMILIES.length);
    expect(natives(all).slice(0, 8)).toEqual([
      "Bahasa Indonesia",
      "Bahasa Melayu",
      "Čeština",
      "Dansk",
      "Deutsch",
      "English",
      "Español",
      "Filipino",
    ]);
  });

  it.each([
    ["espanol", ["Español"]],
    ["GERMAN", ["Deutsch"]],
    ["brasil", ["Português"]],
    ["bahasa", ["Bahasa Indonesia", "Bahasa Melayu"]],
    ["中文", ["中文"]],
  ])("finds %s by its own name, English name or region", (query, found) => {
    expect(natives(searchDictationLanguages(query))).toEqual(found);
  });

  it("finds nothing for an unknown name", () => {
    expect(searchDictationLanguages("klingon")).toEqual([]);
  });
});
