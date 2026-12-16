"use client";
import { ZapDashboardPanel } from "./ZapDashboardPanel";
import { ZapMapPanel } from "./ZapMapPanel";
import { useZapMode } from "./use-zap-mode";

/** The zap plan card: of the dashboard on a dashboard, else of the map. */
export function ZapPanel() {
  const { dashboardId } = useZapMode();
  return dashboardId ? (
    <ZapDashboardPanel dashboardId={dashboardId} />
  ) : (
    <ZapMapPanel />
  );
}
