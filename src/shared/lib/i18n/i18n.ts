import i18next, { type i18n as I18n } from "i18next";
import ICU from "i18next-icu";
import { initReactI18next } from "react-i18next";
import { catalogs, type Message } from "./catalogs";
import { DEFAULT_LOCALE, LOCALES, localeOf, type Locale } from "./locale";

/**
 * A ready i18next instance with every catalog bundled (nothing is fetched).
 * Keys are flat (`chat.input.send`), so the key separator is off; messages are
 * ICU, and a key missing from a locale renders the English text.
 */
export function createI18n(locale: Locale = DEFAULT_LOCALE): I18n {
  const instance = i18next.createInstance();
  instance.use(ICU).use(initReactI18next);
  // Synchronous: resources are inline and no backend plugin is registered.
  void instance.init({
    lng: locale,
    supportedLngs: [...LOCALES],
    fallbackLng: DEFAULT_LOCALE,
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
    resources: Object.fromEntries(
      LOCALES.map((l) => [l, { translation: catalogs[l] }])
    ),
  });
  return instance;
}

/** The app's instance. Starts in English; the locale sync switches it. */
export const i18n = createI18n();

/**
 * The language on show, for code outside React: the shared number and date
 * formatters read it here, so no caller passes a locale. A component that
 * prints their output calls `useTranslation` or `useLocale` to re-render on a
 * switch.
 */
export const activeLocale = (): Locale => localeOf(i18n);

/**
 * A message in English whatever the UI language: for analytics, which must
 * compare across languages, and for tests. Unlike reading `catalogs.en`, it
 * applies ICU (`''` is an apostrophe, `{name}` is filled in).
 */
export const englishT = i18n.getFixedT("en");

/**
 * A `Message` in the language on show, for code outside React (model
 * helpers); a component uses `useMessageText`, which re-renders on a switch.
 */
export function messageText(message: Message): string {
  return i18n.t(message.key, message.values);
}

/** A `Message` in English: `englishT` for code that holds one. */
export function englishText(message: Message): string {
  return englishT(message.key, message.values);
}
