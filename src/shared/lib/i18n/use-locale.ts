import { useTranslation } from "react-i18next";
import { localeOf, type Locale } from "./locale";

/** The active UI locale; re-renders when it changes. */
export function useLocale(): Locale {
  return localeOf(useTranslation().i18n);
}
