"use client";
import { useEffect } from "react";

import useZapDashboardStore from "../model/zap-dashboard-store";
import { ZapPlanCard } from "./ZapPlanCard";

/** The plan card on a dashboard: the last edit, or the edit in planning. */
export function ZapDashboardPanel({ dashboardId }: { dashboardId: string }) {
  const { prompt, status, rows, error, open } = useZapDashboardStore();
  useEffect(() => open(dashboardId), [open, dashboardId]);

  const planning = status === "planning";
  const row = planning ? undefined : rows.at(-1);

  return (
    <ZapPlanCard
      prompt={planning ? prompt : (row?.prompt ?? "")}
      planning={planning}
      steps={row?.plan.steps ?? []}
      stepStatus={row?.stepStatus ?? []}
      decisions={row?.plan.decisions ?? []}
      notes={[...(row?.plan.notes ?? []), ...(row?.warnings ?? [])]}
      emptyText="Nothing to change on this dashboard."
      error={row?.error ?? error}
    />
  );
}
