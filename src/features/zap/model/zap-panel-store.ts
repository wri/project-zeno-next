import { create } from "zustand";

import { COMPACT_CHAT_PANEL_WIDTH_PX } from "@/src/shared/lib/exploration-layout/exploration-layout";

import useZapDashboardStore from "./zap-dashboard-store";
import useZapStore, { type ZapStatus } from "./zap-store";

/** How long the panel stays open after a plan is done, in milliseconds. */
export const COLLAPSE_MS = 1500;

/**
 * The width of the zap bar when it shows its lightning icon only: the input
 * padding (16px each side), the 32px toggle and the 1px card border.
 */
export const ZAP_ICON_BAR_PX = 66;

interface ZapPanelState {
  /** The plan card shows above the prompt bar. */
  open: boolean;
  /** The card shows the decisions of the plan, with their probabilities. */
  details: boolean;
  /**
   * The width of the compact chat column: the full panel, or the zap icon
   * when zap mode shows its bar as an icon. The map controls sit next to it.
   */
  barWidthPx: number;
  setBarWidthPx: (barWidthPx: number) => void;
  /** The prompt bar holds text that is not sent yet: the bar stays open. */
  draft: boolean;
  setDraft: (draft: boolean) => void;
  show: (details?: boolean) => void;
  hide: () => void;
  toggleDetails: () => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;

function clearTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

/**
 * The plan card of zap. It opens when a plan starts and closes again when
 * the plan is done, so zap is a prompt bar only between requests. It stays
 * open on an error and while the user reads the details.
 */
const useZapPanelStore = create<ZapPanelState>((set, get) => ({
  open: false,
  details: false,
  barWidthPx: COMPACT_CHAT_PANEL_WIDTH_PX,
  setBarWidthPx: (barWidthPx) => set({ barWidthPx }),
  draft: false,
  setDraft: (draft) => set({ draft }),
  show: (details = get().details) => {
    clearTimer();
    set({ open: true, details });
  },
  hide: () => {
    clearTimer();
    set({ open: false, details: false });
  },
  toggleDetails: () => {
    clearTimer();
    set((state) => ({ details: !state.details }));
  },
}));

/**
 * Opens the card for a new plan or an error. Closes it after a plan, unless
 * the plan has something to read: a note, a warning, a failed step or no
 * change at all.
 */
function follow(
  status: ZapStatus,
  previous: ZapStatus,
  toRead: () => boolean
): void {
  if (status === previous) return;
  const panel = useZapPanelStore.getState();
  if (status === "planning" || status === "error") {
    panel.show(status === "planning" ? false : undefined);
  } else if (status === "done" && panel.open && !panel.details && !toRead()) {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      if (!useZapPanelStore.getState().details) {
        useZapPanelStore.setState({ open: false });
      }
    }, COLLAPSE_MS);
  }
}

const hasNews = (
  plan: { steps: unknown[]; notes: string[] } | undefined,
  more: { warnings?: string[]; failed?: boolean } = {}
) =>
  !plan ||
  plan.steps.length === 0 ||
  plan.notes.length > 0 ||
  (more.warnings?.length ?? 0) > 0 ||
  more.failed === true;

useZapStore.subscribe((state, previous) =>
  follow(state.status, previous.status, () => {
    const row = state.rows[state.index];
    return hasNews(row?.plan, { failed: row?.stepStatus.includes("failed") });
  })
);
useZapDashboardStore.subscribe((state, previous) =>
  follow(state.status, previous.status, () => {
    const row = state.rows.at(-1);
    return hasNews(row?.plan, {
      warnings: row?.warnings,
      failed: row?.outcome === "failed",
    });
  })
);

export default useZapPanelStore;
