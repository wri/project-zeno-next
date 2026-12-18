import type { Locale } from "@/src/shared/lib/i18n";
import {
  familyForLang,
  VOICE_LANGUAGE_FAMILIES,
  type VoiceLanguageFamily,
} from "./speechLang";

const byNativeName = (a: VoiceLanguageFamily, b: VoiceLanguageFamily) =>
  a.native.localeCompare(b.native, "en");

/** The whole catalogue, A–Z by each language's own name. */
const A_TO_Z = [...VOICE_LANGUAGE_FAMILIES].sort(byNativeName);

/** The six app languages, A–Z by their own names. */
const APP_LANGUAGES = A_TO_Z.filter((f) => f.locale);

export interface DictationMenuSections {
  /** The current dictation language, then the preferred one when it differs. */
  suggested: VoiceLanguageFamily[];
  /** The other app languages. */
  priority: VoiceLanguageFamily[];
}

/**
 * The first view of the dictation language menu, for the current dictation
 * tag and the signed-in user's preferred language (null when unknown).
 */
export function dictationMenuSections(
  current: string,
  preferred: Locale | null
): DictationMenuSections {
  const suggested = [
    familyForLang(current),
    APP_LANGUAGES.find((f) => f.locale === preferred),
  ].filter(
    (f, i, all): f is VoiceLanguageFamily => !!f && all.indexOf(f) === i
  );
  return {
    suggested,
    priority: APP_LANGUAGES.filter((f) => !suggested.includes(f)),
  };
}

/** Case- and accent-free, so "espanol" finds "Español". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * The "All languages" view: every language A–Z, or those whose own name,
 * English name or region matches the query.
 */
export function searchDictationLanguages(query: string): VoiceLanguageFamily[] {
  const q = fold(query.trim());
  if (!q) return A_TO_Z;
  return A_TO_Z.filter((f) =>
    [f.native, f.base, ...(f.variants?.map((v) => v.tag) ?? [])].some((name) =>
      fold(name).includes(q)
    )
  );
}
