"use client";

import { useEffect, useState } from "react";

import { isAppModalOpen } from "../lib/app-modal";

/**
 * Whether an app modal dialog is open now (see `APP_MODAL_SELECTOR`). Watches
 * the page for dialogs that open, close or unmount, so the tour hides in the
 * same frame as the dialog shows, without a poll.
 */
export function useAppModalOpen(): boolean {
  const [open, setOpen] = useState(() => isAppModalOpen(document));
  useEffect(() => {
    const check = () => setOpen(isAppModalOpen(document));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-state", "aria-modal", "role"],
    });
    return () => observer.disconnect();
  }, []);
  return open;
}
