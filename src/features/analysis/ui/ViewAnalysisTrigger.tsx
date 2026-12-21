import { useEffect } from "react";

import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";

import useSelectionStore from "../model/selection-store";
import { analysableDataset } from "@/app/utils/analysableDataset";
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
  const datasetId = useMapStore((s) => analysableDataset(s.layers)?.id);
  const dateRange = useChatStore((state) => state.dateRange);

  useEffect(() => {
    if (!selection) return;
    showViewAnalysisNudge(selection);
  }, [selection, datasetId, dateRange]);

  return null;
}
