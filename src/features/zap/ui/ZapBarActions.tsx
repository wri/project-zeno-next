"use client";
import { IconButton } from "@chakra-ui/react";
import { ArrowCounterClockwiseIcon, InfoIcon } from "@phosphor-icons/react";

import useZapDashboardStore from "../model/zap-dashboard-store";
import useZapPanelStore from "../model/zap-panel-store";
import useZapStore from "../model/zap-store";
import { canUndoDashboard, undoDashboardZap } from "./run-dashboard-zap";
import { isZapBusy, undoZap } from "./run-zap";

/**
 * The zap buttons in the prompt bar: undo the last change, and show the
 * plan with its details again after the card closed.
 */
export function ZapBarActions({ dashboardId }: { dashboardId: string | null }) {
  const map = useZapStore();
  const dashboard = useZapDashboardStore();
  const panel = useZapPanelStore();

  const onDashboard = dashboardId !== null;
  const busy = isZapBusy(onDashboard ? dashboard.status : map.status);
  const hasPlan = onDashboard ? dashboard.rows.length > 0 : map.index >= 0;
  const canUndo = onDashboard
    ? canUndoDashboard(dashboard.rows)
    : map.index >= 0;

  if (!hasPlan && !canUndo) return null;
  return (
    <>
      <IconButton
        aria-label="Undo the last zap change"
        title="Undo"
        size="xs"
        variant="ghost"
        flexShrink={0}
        disabled={busy || !canUndo}
        onClick={() => void (onDashboard ? undoDashboardZap() : undoZap())}
      >
        <ArrowCounterClockwiseIcon />
      </IconButton>
      <IconButton
        aria-label="Show the plan and its details"
        title="Show details"
        size="xs"
        variant="ghost"
        flexShrink={0}
        disabled={!hasPlan}
        aria-pressed={panel.open && panel.details}
        onClick={() =>
          panel.open && panel.details ? panel.hide() : panel.show(true)
        }
      >
        <InfoIcon />
      </IconButton>
    </>
  );
}
