import { useTranslation } from "react-i18next";
import type { Message } from "./catalogs";

/**
 * Words a `Message` in the language on show, and re-renders when it changes.
 * A plain string is text from outside the catalog (the backend's own words,
 * a name) and comes back as it is.
 */
export function useMessageText(): (message: Message | string) => string {
  const { t } = useTranslation();
  return (message) =>
    typeof message === "string" ? message : t(message.key, message.values);
}
