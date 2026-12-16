"use client";
import useZapStore from "../model/zap-store";
import { ZapPlanCard } from "./ZapPlanCard";

/** The plan card on the map: the plan of the selected row, or the plan in planning. */
export function ZapMapPanel() {
  const { prompt, status, rows, index, error } = useZapStore();
  const planning = status === "planning";
  const row = !planning && index >= 0 ? rows[index] : undefined;

  return (
    <ZapPlanCard
      prompt={planning ? prompt : (row?.prompt ?? "")}
      planning={planning}
      steps={row?.plan.steps ?? []}
      stepStatus={row?.stepStatus ?? []}
      stepDetail={(step, s) =>
        s === "skipped" && step.kind === "analysis"
          ? "No chart for this area type"
          : step.detail
      }
      decisions={row?.plan.decisions ?? []}
      notes={row?.plan.notes ?? []}
      emptyText="Nothing to change on the map. Name a topic or a place, e.g. “fires in Bolivia”."
      error={error}
    />
  );
}
