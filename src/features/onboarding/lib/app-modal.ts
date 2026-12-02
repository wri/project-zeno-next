/**
 * An app dialog that takes the whole page (a full-screen chart, the dataset
 * information, the upload dialog) opens below the tour's layer, which would
 * dim it and catch its presses. While one is open the tour steps aside: its
 * layer hides, and comes back on the same step when the dialog closes.
 */

/**
 * An open modal dialog. Chakra's Dialog and Drawer (zag) render their content
 * with these three attributes; a closed one that stays mounted reads
 * `data-state="closed"`. The tour's own card is `aria-modal="false"`, and
 * non-modal layers (popovers, menus, tooltips) set no `aria-modal="true"`.
 */
export const APP_MODAL_SELECTOR =
  '[role="dialog"][aria-modal="true"][data-state="open"]';

/** Whether an app modal dialog is open under `root` (the document). */
export function isAppModalOpen(
  root: Pick<ParentNode, "querySelector">
): boolean {
  return root.querySelector(APP_MODAL_SELECTOR) !== null;
}
