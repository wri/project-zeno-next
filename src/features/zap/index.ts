/**
 * Public API of the `zap` feature: one prompt to a plan, decided by the
 * decider in `POST /api/zap` and run here at once, without the agent. On
 * the map, the plan changes the dataset, the area and the charts. On a
 * dashboard that the user owns, the plan adds charts, maps, template
 * sections, imagery and empty sections, and moves, resizes or renames an
 * item, or adds a widget again for a new period. Undo takes back the last
 * change. Zap is a prompt bar; the plan card opens only while zap works.
 */
export { ZapPanel } from "./ui/ZapPanel";
export { ZapBarActions } from "./ui/ZapBarActions";
export { ZapRunner } from "./ui/ZapRunner";
export { submitZap, useZapBusy } from "./ui/submit-zap";
export { useZapMode, ZAP_FEATURE_FLAG } from "./ui/use-zap-mode";
export { default as useZapStore, type ZapMode } from "./model/zap-store";
export {
  default as useZapPanelStore,
  ZAP_ICON_BAR_PX,
} from "./model/zap-panel-store";
export {
  setZapDashboardPort,
  type ZapDashboardPort,
} from "./model/dashboard-port";
