import { create } from "zustand";
import { widgetViewKey } from "@/src/shared/lib/widget-view-key";
import type { FluxMeasure } from "@/src/shared/lib/flux-tooltip";

export interface NetFluxView {
  measure: FluxMeasure;
}

/** Matches the design's default frame ("TS · Gross"). */
export const DEFAULT_NET_FLUX_VIEW: NetFluxView = { measure: "gross" };

export interface NetFluxViewState {
  byWidget: Record<string, NetFluxView>;
  setView: (widgetId: string, patch: Partial<NetFluxView>) => void;
  /**
   * Selected chart per net-flux group (see `netFluxGroupKey`). Keyed by group
   * rather than widget because the choice is "which of these three roll-ups",
   * which outlives any one of them.
   */
  detailByGroup: Record<string, string>;
  selectDetail: (groupKey: string, widgetId: string) => void;
}

/**
 * MEASURE selection for the net-flux insight, keyed by widget id.
 *
 * Shared rather than component-local because the design places the pill
 * *outside* the widget card (in the workspace shell) while the chart that
 * reacts to it renders inside — two components with no common ancestor that
 * knows about net flux. Keyed by widget id so several net-flux insights in the
 * workspace stack keep independent selections.
 */
const useNetFluxViewStore = create<NetFluxViewState>((set) => ({
  byWidget: {},
  detailByGroup: {},
  selectDetail: (groupKey, widgetId) =>
    set((state) => ({
      detailByGroup: { ...state.detailByGroup, [groupKey]: widgetId },
    })),
  setView: (widgetId, patch) =>
    set((state) => ({
      byWidget: {
        ...state.byWidget,
        [widgetId]: {
          ...DEFAULT_NET_FLUX_VIEW,
          ...state.byWidget[widgetId],
          ...patch,
        },
      },
    })),
}));

export const netFluxViewKey = widgetViewKey;

export default useNetFluxViewStore;
