import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";

import useSelectionStore from "../model/selection-store";
import { analysableDataset } from "../lib/analysable-dataset";
import { showViewAnalysisNudge } from "./show-view-analysis-nudge";

/**
 * Render-null watcher that surfaces the direct-analysis "View Analysis" nudge
 * whenever an area selection and an active dataset coexist.
 *
 * Mounted once in the (chat) layout; showViewAnalysisNudge is idempotent, so
 * re-runs on unrelated context changes are harmless.
 */
export function ViewAnalysisTrigger() {
  const selection = useSelectionStore((state) => state.selection);
  const dataset = useMapStore(
    useShallow((state) => analysableDataset(state.layers))
  );
  const dateRange = useChatStore((state) => state.dateRange);

  useEffect(() => {
    if (!selection) return;
    showViewAnalysisNudge(selection);
  }, [selection, dataset, dateRange]);

  return null;
}
