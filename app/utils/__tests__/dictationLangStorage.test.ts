import { describe, expect, it } from "vitest";
import { loadDictationLang, saveDictationLang } from "../dictationLangStorage";

/** A `Storage` backed by a Map, so the test needs no browser. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

const throwing: Storage = {
  ...memoryStorage(),
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("dictation language storage", () => {
  it("reads back a saved language", () => {
    const storage = memoryStorage();
    saveDictationLang(storage, "es-419");
    expect(loadDictationLang(storage)).toBe("es-419");
  });

  it("has nothing for a device that never chose", () => {
    expect(loadDictationLang(memoryStorage())).toBeNull();
    expect(loadDictationLang(null)).toBeNull();
  });

  it.each(["xx-YY", "", "en", "fr-CA", '"en-US"'])(
    "falls back to the default for a stored %j the picker does not offer",
    (stored) => {
      expect(
        loadDictationLang(memoryStorage({ gnw_dictation_lang: stored }))
      ).toBeNull();
    }
  );

  it("never throws when storage is blocked", () => {
    expect(loadDictationLang(throwing)).toBeNull();
    expect(() => saveDictationLang(throwing, "en-US")).not.toThrow();
    expect(() => saveDictationLang(null, "en-US")).not.toThrow();
  });
});
