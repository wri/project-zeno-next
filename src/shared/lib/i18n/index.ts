/**
 * Public API of the shared i18n layer: react-i18next with ICU catalogs bundled
 * in `messages/` (en is the source), and one pure locale resolver used by the
 * UI and dictation.
 */
export {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_COOKIE,
  htmlLang,
  isLocale,
  localeOf,
  matchLocale,
  resolveLocale,
  type Locale,
} from "./locale";
export { catalogs, type Message, type MessageKey } from "./catalogs";
export {
  activeLocale,
  createI18n,
  englishT,
  englishText,
  i18n,
  messageText,
} from "./i18n";
export { applyLocale, followPreferredLocale, rememberLocale } from "./browser";
export { useLocale } from "./use-locale";
export { useMessageText } from "./use-message-text";
export { I18nextProvider, Trans, useTranslation } from "react-i18next";
