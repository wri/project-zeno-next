"use client";

import {
  i18n,
  useTranslation,
  type Message,
  type MessageKey,
} from "@/src/shared/lib/i18n";

/*
 * The name of a control whose component renders an i18n message. The tour
 * takes it from the same key, so it matches the screen in the user's locale;
 * the tour's own copy stays English. tests/architecture/tour-contract.test.ts
 * checks that the component renders the key the tour uses.
 */

/** For copy in JSX. A hook, so the name changes when the locale does. */
export function UiLabel({
  i18nKey,
  values,
  bold = false,
}: {
  i18nKey: MessageKey;
  values?: Message["values"];
  bold?: boolean;
}) {
  const { t } = useTranslation();
  const label = t(i18nKey, values);
  return bold ? <b>{label}</b> : <>{label}</>;
}

/** For copy that must be a string (status lines, hints): the locale now. */
export function uiLabelText(
  i18nKey: MessageKey,
  values?: Message["values"]
): string {
  return i18n.t(i18nKey, values);
}
