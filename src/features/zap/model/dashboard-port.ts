// A type-only import: zap uses the dashboards feature through this port, so
// there is no runtime import from zap to dashboards. The dashboard page mounts
// the chat panel, which mounts zap: a runtime import would close a cycle.
import type * as Dashboards from "@/src/features/dashboards";

/**
 * What zap uses of the dashboards feature. The dashboard route sets it: zap
 * edits a dashboard only on its page.
 */
export type ZapDashboardPort = Pick<
  typeof Dashboards,
  | "addSection"
  | "addWidget"
  | "applyAnalysisTemplate"
  | "dashboardKeys"
  | "deleteSection"
  | "deleteWidget"
  | "renameDashboard"
  | "updateSection"
  | "updateWidget"
>;

export type ZapDashboard = Dashboards.Dashboard;

let port: ZapDashboardPort | null = null;

export function setZapDashboardPort(next: ZapDashboardPort | null): void {
  port = next;
}

export function zapDashboards(): ZapDashboardPort {
  if (!port) throw new Error("The zap dashboard port is not set.");
  return port;
}

export const zapDashboardPortSet = (): boolean => port !== null;
