import { matchLocale, type Locale } from "@/src/shared/lib/i18n";

// The default speech-recognition tag per UI locale. Region qualification
// meaningfully improves recognition accuracy; pt-BR in particular fits GNW's
// Amazonia focus. All values are locales Chrome's SpeechRecognition accepts.
const REGION_QUALIFIED: Record<Locale, string> = {
  en: "en-US",
  fr: "fr-FR",
  es: "es-ES",
  pt: "pt-BR",
  id: "id-ID",
  zh: "zh-CN",
};

export interface VoiceLanguageVariant {
  /** BCP-47 tag passed to SpeechRecognition. */
  code: string;
  /** Short chip label in the language's own words, e.g. "US", "Brasil". */
  tag: string;
}

interface VoiceLanguageFamilyBase {
  /** English display name, e.g. "Spanish". */
  base: string;
  /** Endonym, e.g. "Español". */
  native: string;
  /** The app language it matches: one of the menu's "Priority languages". */
  locale?: Locale;
}

/** A language in the dictation picker: one code, or regional variants. */
export type VoiceLanguageFamily = VoiceLanguageFamilyBase &
  (
    | { variants: VoiceLanguageVariant[]; code?: never }
    | { code: string; variants?: never }
  );

// The full catalogue offered in the dictation picker. Every code is a locale
// the browser's Web Speech API accepts. The first variant of a family is the
// one a click on its row picks (the region `speechLangForLocale` defaults to).
export const VOICE_LANGUAGE_FAMILIES: VoiceLanguageFamily[] = [
  {
    base: "English",
    native: "English",
    locale: "en",
    variants: [
      { code: "en-US", tag: "US" },
      { code: "en-GB", tag: "UK" },
    ],
  },
  {
    base: "Spanish",
    native: "Español",
    locale: "es",
    variants: [
      { code: "es-ES", tag: "España" },
      { code: "es-419", tag: "Latinoamérica" },
    ],
  },
  {
    base: "Portuguese",
    native: "Português",
    locale: "pt",
    variants: [
      { code: "pt-BR", tag: "Brasil" },
      { code: "pt-PT", tag: "Portugal" },
    ],
  },
  {
    base: "Chinese",
    native: "中文",
    locale: "zh",
    variants: [
      { code: "zh-CN", tag: "简体" },
      { code: "zh-TW", tag: "繁體" },
    ],
  },
  { base: "French", native: "Français", locale: "fr", code: "fr-FR" },
  { base: "Arabic", native: "العربية", code: "ar-SA" },
  { base: "Hindi", native: "हिन्दी", code: "hi-IN" },
  {
    base: "Indonesian",
    native: "Bahasa Indonesia",
    locale: "id",
    code: "id-ID",
  },
  { base: "Bengali", native: "বাংলা", code: "bn-IN" },
  { base: "Czech", native: "Čeština", code: "cs-CZ" },
  { base: "Danish", native: "Dansk", code: "da-DK" },
  { base: "Dutch", native: "Nederlands", code: "nl-NL" },
  { base: "Filipino", native: "Filipino", code: "fil-PH" },
  { base: "Finnish", native: "Suomi", code: "fi-FI" },
  { base: "German", native: "Deutsch", code: "de-DE" },
  { base: "Greek", native: "Ελληνικά", code: "el-GR" },
  { base: "Gujarati", native: "ગુજરાતી", code: "gu-IN" },
  { base: "Hungarian", native: "Magyar", code: "hu-HU" },
  { base: "Italian", native: "Italiano", code: "it-IT" },
  { base: "Japanese", native: "日本語", code: "ja-JP" },
  { base: "Kiswahili", native: "Kiswahili", code: "sw-KE" },
  { base: "Korean", native: "한국어", code: "ko-KR" },
  { base: "Malay", native: "Bahasa Melayu", code: "ms-MY" },
  { base: "Norwegian", native: "Norsk", code: "nb-NO" },
  { base: "Polish", native: "Polski", code: "pl-PL" },
  { base: "Romanian", native: "Română", code: "ro-RO" },
  { base: "Russian", native: "Русский", code: "ru-RU" },
  { base: "Swedish", native: "Svenska", code: "sv-SE" },
  { base: "Tamil", native: "தமிழ்", code: "ta-IN" },
  { base: "Telugu", native: "తెలుగు", code: "te-IN" },
  { base: "Thai", native: "ภาษาไทย", code: "th-TH" },
  { base: "Turkish", native: "Türkçe", code: "tr-TR" },
  { base: "Ukrainian", native: "Українська", code: "uk-UA" },
  { base: "Urdu", native: "اردو", code: "ur-PK" },
  { base: "Vietnamese", native: "Tiếng Việt", code: "vi-VN" },
];

/** Every BCP-47 tag a family offers, its default (first variant) first. */
export function familyCodes(family: VoiceLanguageFamily): string[] {
  return family.variants ? family.variants.map((v) => v.code) : [family.code];
}

/** Every tag the picker offers; its length is the "All languages (39)" count. */
export const VOICE_LANGUAGE_CODES: string[] =
  VOICE_LANGUAGE_FAMILIES.flatMap(familyCodes);

const languageSubtag = (tag: string) => tag.split("-")[0].toLowerCase();

/**
 * The family a BCP-47 tag belongs to: the one that offers it, else the one
 * with its language subtag (a browser region the catalogue lacks, e.g.
 * "fr-CA" from `speechLangForLocale`), else undefined.
 */
export function familyForLang(code: string): VoiceLanguageFamily | undefined {
  return (
    VOICE_LANGUAGE_FAMILIES.find((f) => familyCodes(f).includes(code)) ??
    VOICE_LANGUAGE_FAMILIES.find((f) =>
      familyCodes(f).some((c) => languageSubtag(c) === languageSubtag(code))
    )
  );
}

/**
 * The language's own name for a BCP-47 tag, with its region when it has
 * one ("English (US)", "Português (Brasil)", "Français"), for the dictation
 * chip and copy. Falls back to the raw tag outside the catalogue.
 */
export function labelForLang(code: string): string {
  const family = familyForLang(code);
  if (!family) return code;
  const variant = family.variants?.find((v) => v.code === code);
  if (variant) return `${family.native} (${variant.tag})`;
  if (familyCodes(family).includes(code)) return family.native;
  const region = code.split("-").slice(1).join("-");
  return region ? `${family.native} (${region.toUpperCase()})` : family.native;
}

/** The language's own name without a region ("Español"), else the raw tag. */
export function nativeNameForLang(code: string): string {
  return familyForLang(code)?.native ?? code;
}

/**
 * The default dictation language: the UI locale (from the shared resolver),
 * region-qualified. The Web Speech API cannot detect the spoken language, so
 * it follows the UI. When the browser lists a regional tag of the same
 * language (e.g. "pt-PT" for a "pt" UI) that region is kept for its accent.
 */
export function speechLangForLocale(
  locale: Locale,
  browserLanguages: readonly string[]
): string {
  if (locale === "zh") return REGION_QUALIFIED.zh;
  const regional = browserLanguages.find(
    (tag) => tag.includes("-") && matchLocale(tag) === locale
  );
  return regional ?? REGION_QUALIFIED[locale];
}
