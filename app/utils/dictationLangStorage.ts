import { VOICE_LANGUAGE_CODES } from "./speechLang";

// The dictation language chosen on this device, kept between visits. The
// storage is passed in so this module stays free of browser globals.
const KEY = "gnw_dictation_lang";

/**
 * This device's dictation language: a code the picker offers, else null (the
 * default applies), including for an unknown or unreadable value. Never throws.
 */
export function loadDictationLang(storage: Storage | null): string | null {
  try {
    const stored = storage?.getItem(KEY);
    return stored && VOICE_LANGUAGE_CODES.includes(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Remembers a dictation language on this device. Never throws. */
export function saveDictationLang(storage: Storage | null, code: string): void {
  try {
    storage?.setItem(KEY, code);
  } catch {
    // Storage can be full or blocked (private windows): keep the session's choice.
  }
}
