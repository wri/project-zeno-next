import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import useZapDashboardStore from "../zap-dashboard-store";
import useZapPanelStore, { COLLAPSE_MS } from "../zap-panel-store";
import type { ZapPlan } from "../zap-plan";
import useZapStore from "../zap-store";

const PLAN: ZapPlan = {
  steps: [{ kind: "area", title: "Go to Pará", detail: "", args: {} as never }],
  decisions: [{ question: "Place", label: "Pará", probability: 0.9 }],
  notes: [],
};

function mapRow(plan: ZapPlan) {
  useZapStore.setState({
    rows: [
      {
        id: "r1",
        prompt: "Pará",
        plan,
        state: {},
        stepStatus: plan.steps.map(() => "done"),
        view: { layers: [], areas: [] },
      },
    ],
    index: 0,
  });
}

describe("zap panel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useZapStore.setState({ status: "idle", rows: [], index: -1 });
    useZapDashboardStore.setState({ status: "idle", rows: [] });
    useZapPanelStore.getState().hide();
  });
  afterEach(() => vi.useRealTimers());

  it("opens while zap works and closes when the plan is done", () => {
    useZapStore.setState({ status: "planning" });
    expect(useZapPanelStore.getState()).toMatchObject({
      open: true,
      details: false,
    });

    mapRow(PLAN);
    useZapStore.setState({ status: "done" });
    expect(useZapPanelStore.getState().open).toBe(true);

    vi.advanceTimersByTime(COLLAPSE_MS);
    expect(useZapPanelStore.getState().open).toBe(false);
  });

  it("stays open while the user reads the details", () => {
    useZapStore.setState({ status: "planning" });
    mapRow(PLAN);
    useZapStore.setState({ status: "done" });
    useZapPanelStore.getState().toggleDetails();

    vi.advanceTimersByTime(COLLAPSE_MS * 2);
    expect(useZapPanelStore.getState()).toMatchObject({
      open: true,
      details: true,
    });
  });

  it("stays open for a note, no change or an error", () => {
    useZapStore.setState({ status: "planning" });
    mapRow({ ...PLAN, notes: ["No chart for this area."] });
    useZapStore.setState({ status: "done" });
    vi.advanceTimersByTime(COLLAPSE_MS);
    expect(useZapPanelStore.getState().open).toBe(true);

    useZapPanelStore.getState().hide();
    useZapDashboardStore.setState({ status: "error", error: "Undo failed" });
    expect(useZapPanelStore.getState().open).toBe(true);
  });

  it("shows the details again on request", () => {
    useZapPanelStore.getState().show(true);
    expect(useZapPanelStore.getState()).toMatchObject({
      open: true,
      details: true,
    });
  });
});
