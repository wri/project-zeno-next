import useChatStore from "@/app/store/chatStore";
import useMapStore from "@/app/store/mapStore";
import {
  analysableDataset,
  resolveAnalysisWindow,
  type AreaSelection,
} from "@/src/features/analysis";

/**
 * Surfaces the create-dashboard nudge for an area selection. Same intentional
 * gate as the View Analysis nudge: only when a dataset is active
 * alongside the selected area. Returns whether a nudge was surfaced.
 *
 * Two things must hold beyond that gate:
 *
 *  - the selection resolved a src id and a subtype. POST /api/dashboards
 *    requires both, so a nudge without them could only fail on click.
 *  - a dataset is active, which supplies the insight seeded into the new
 *    dashboard (PZB-1119: "populated with non-generative insights for the
 *    active dataset").
 */
export function showCreateDashboardNudge(selection: AreaSelection): boolean {
  if (!selection.name) return false;

  const { srcId, subtype } = selection;
  if (!srcId || !subtype) return false;

  // A visible dataset layer IS the active dataset, picked by the same rule
  // as the View Analysis nudge: a dashboard is built from analytics, which a
  // view-only dataset has no endpoint for.
  const dataset = analysableDataset(useMapStore.getState().layers);
  if (!dataset) return false;

  const { id: datasetId, name: datasetName } = dataset;

  const { startDate, endDate } = resolveAnalysisWindow(
    datasetId,
    useChatStore.getState().dateRange
  );

  // Idempotent for the live nudge: the reactive trigger re-runs on every
  // context change, and an identical re-upsert would churn the card.
  //
  // The key is every input a click would act on, not just the AOI: the dataset
  // and the date window both decide which insight gets seeded into the new
  // dashboard, and the area name is the dashboard's name. Leaving any of them
  // out would let a re-run short-circuit on a stale payload — a renamed area
  // would keep offering "Create Dashboard for <old name>".
  const pending = useChatStore
    .getState()
    .messages.find((m) => m.type === "create-dashboard-nudge");
  if (
    pending?.createDashboardSuggestion?.source === selection.source &&
    pending.createDashboardSuggestion.srcId === srcId &&
    pending.createDashboardSuggestion.areaName === selection.name &&
    pending.createDashboardSuggestion.datasetId === datasetId &&
    pending.createDashboardSuggestion.startDate === startDate &&
    pending.createDashboardSuggestion.endDate === endDate
  ) {
    return true;
  }

  useChatStore.getState().upsertCreateDashboardNudge({
    areaName: selection.name,
    source: selection.source,
    srcId,
    subtype,
    datasetId,
    datasetName,
    startDate,
    endDate,
  });
  return true;
}
