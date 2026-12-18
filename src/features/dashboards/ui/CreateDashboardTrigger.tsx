import { useEffect } from "react";

import useMapStore from "@/app/store/mapStore";
import useChatStore from "@/app/store/chatStore";
import { useSelectionStore } from "@/src/features/analysis";

import { showCreateDashboardNudge } from "./show-create-dashboard-nudge";

/**
 * Render-null watcher that surfaces the "Create Dashboard" nudge whenever an
 * analysis selection and an active dataset coexist. Mounted once in the (chat)
 * layout.
 *
 * showCreateDashboardNudge is idempotent per area, name, dataset and date
 * window, so re-runs on unrelated context changes are harmless. A rename
 * changes the name and refreshes the button.
 */
export function CreateDashboardTrigger() {
  const selection = useSelectionStore((state) => state.selection);
  const layers = useMapStore((state) => state.layers);
  // The seeded insight uses the pinned window, so a date change makes the
  // standing offer stale — re-run to re-key it.
  const dateRange = useChatStore((state) => state.dateRange);

  useEffect(() => {
    if (!selection) return;
    showCreateDashboardNudge(selection);
  }, [selection, layers, dateRange]);

  return null;
}
