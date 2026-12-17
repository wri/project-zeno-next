import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ZapDashboardStep, ZapPlan } from "../../model/zap-plan";
import useZapDashboardStore from "../../model/zap-dashboard-store";
import {
  setZapDashboardPort,
  type ZapDashboardPort,
} from "../../model/dashboard-port";

const fetchZapPlan = vi.fn();
const addWidget = vi.fn();
const applyAnalysisTemplate = vi.fn();
const addSection = vi.fn();
const updateWidget = vi.fn();
const updateSection = vi.fn();
const renameDashboard = vi.fn();
const deleteWidget = vi.fn();
const deleteSection = vi.fn();
const runAnalysis = vi.fn();
const invalidateQueries = vi.fn();
const setQueryData = vi.fn();

vi.mock("../../api/zap-client", () => ({
  fetchZapPlan: (...args: unknown[]) => fetchZapPlan(...args),
}));
vi.mock("@/src/features/analysis", () => ({
  analysisService: { run: (...args: unknown[]) => runAnalysis(...args) },
}));
vi.mock("@/src/shared/api/query-client", () => ({
  queryClient: {
    invalidateQueries: (...args: unknown[]) => invalidateQueries(...args),
    setQueryData: (...args: unknown[]) => setQueryData(...args),
  },
}));

const {
  canUndoDashboard,
  dashboardCurrent,
  runDashboardZap,
  undoDashboardZap,
} = await import("../run-dashboard-zap");

const D = "d1";
const AOI = { source: "gadm", src_id: "BRA.14_1", subtype: "state-province" };

const CHART: ZapDashboardStep = {
  kind: "add_chart",
  title: "Add chart: Tree cover loss",
  detail: "2015–2025 · Pará, Brazil",
  args: {
    dashboard_id: D,
    dataset_name: "Tree cover loss",
    analyze: {
      aois: [AOI],
      dataset_id: 4,
      start_date: "2015-01-01",
      end_date: "2025-12-31",
      context_layer: "primary_forest",
      canopy_cover: null,
    },
    widget: {
      widget_type: "insight",
      insight_id: null,
      config: { default_view: "chart" },
    },
  },
};

const MAP: ZapDashboardStep = {
  kind: "add_map",
  title: "Add map: Tree cover loss due to fires",
  detail: "",
  args: {
    dashboard_id: D,
    dataset_name: "Tree cover loss due to fires",
    widget: {
      widget_type: "map",
      insight_id: null,
      config: { default_view: "map", dataset: { dataset_id: 10 } },
    },
  },
};

const TEMPLATE: ZapDashboardStep = {
  kind: "add_template",
  title: "Add section: Tree cover loss and its drivers",
  detail: "",
  args: { dashboard_id: D, template: "forest-loss-drivers", args: {} },
};

const IMAGERY: ZapDashboardStep = {
  kind: "add_imagery",
  title: "Add imagery: Sentinel-2",
  detail: "",
  args: {
    dashboard_id: D,
    widget: {
      widget_type: "map",
      insight_id: null,
      config: {
        default_view: "map",
        imagery: { provider: "sentinel-2", mosaic_id: "m-1", tile_url: "t" },
      },
    },
  },
};

const STATE = {
  page: "dashboard" as const,
  dashboard_id: D,
  area: { name: "Pará, Brazil", source: "gadm", src_id: "BRA.14_1" },
  dataset_id: 4,
  start_date: "2015-01-01",
  end_date: "2025-12-31",
};

function plan(
  steps: ZapDashboardStep[],
  extra: Partial<ZapPlan> = {}
): ZapPlan {
  return {
    steps,
    decisions: [],
    notes: [],
    ...extra,
  };
}

/** A dashboard response with widgets as `[id, type, insight, created]`. */
function dashboard(...widgets: [string, string, string | null, string][]) {
  return {
    id: D,
    widgets: widgets.map(([id, widget_type, insight_id, created_at]) => ({
      id,
      widget_type,
      insight_id,
      created_at,
    })),
  };
}

const lastRow = () => {
  const { rows } = useZapDashboardStore.getState();
  return rows[rows.length - 1];
};

const MOVE: ZapDashboardStep = {
  kind: "move",
  title: 'Move: Chart "Tree cover loss"',
  detail: "",
  args: {
    dashboard_id: D,
    widget_id: "w1",
    widget_label: 'Chart "Tree cover loss"',
    destination_label: 'section "Fires"',
    patch: { section_id: "s9" },
    undo_patch: { section_id: null, position: 2 },
  },
};

const RENAME_SECTION: ZapDashboardStep = {
  kind: "rename",
  title: 'Rename: section "Fires"',
  detail: "",
  args: {
    dashboard_id: D,
    target_type: "section",
    section_id: "s9",
    old_title: "Fires",
    title: "Fire season",
    patch: { title: "Fire season" },
    undo_patch: { title: "Fires" },
  },
};

const RENAME_DASHBOARD: ZapDashboardStep = {
  kind: "rename",
  title: "Rename: dashboard",
  detail: "",
  args: {
    dashboard_id: D,
    target_type: "dashboard",
    section_id: null,
    old_title: "Pará",
    title: "Pará forests",
    patch: { name: "Pará forests" },
    undo_patch: { name: "Pará" },
  },
};

const PERIOD: ZapDashboardStep = {
  kind: "change_period",
  title: 'Change period: Chart "Tree cover loss"',
  detail: "",
  args: {
    dashboard_id: D,
    widget_id: "w1",
    widget_label: 'Chart "Tree cover loss"',
    dataset_name: "Tree cover loss",
    old_start_date: "2015-01-01",
    old_end_date: "2025-12-31",
    analyze: {
      aois: [AOI],
      dataset_id: 4,
      start_date: "2020-01-01",
      end_date: "2020-12-31",
    },
    widget: {
      widget_type: "insight",
      insight_id: null,
      config: { default_view: "chart" },
      section_id: null,
    },
  },
};

function resetStore() {
  useZapDashboardStore.setState({
    dashboardId: null,
    rows: [],
    status: "idle",
    error: null,
    prompt: "",
  });
  useZapDashboardStore.getState().open(D);
}

setZapDashboardPort({
  addWidget: (...args: unknown[]) => addWidget(...args),
  applyAnalysisTemplate: (...args: unknown[]) => applyAnalysisTemplate(...args),
  addSection: (...args: unknown[]) => addSection(...args),
  updateWidget: (...args: unknown[]) => updateWidget(...args),
  updateSection: (...args: unknown[]) => updateSection(...args),
  renameDashboard: (...args: unknown[]) => renameDashboard(...args),
  deleteWidget: (...args: unknown[]) => deleteWidget(...args),
  deleteSection: (...args: unknown[]) => deleteSection(...args),
  dashboardKeys: {
    all: ["dashboards"],
    detail: (id: string) => ["dashboards", id],
  },
} as unknown as ZapDashboardPort);

describe("runDashboardZap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  it("adds a chart at once and keeps its ids and data for the next request", async () => {
    fetchZapPlan.mockResolvedValue(plan([CHART]));
    runAnalysis.mockResolvedValue({ id: "i1" });
    addWidget.mockResolvedValue(
      dashboard(
        ["w0", "insight", "i0", "2026-01-01"],
        ["w1", "insight", "i1", "2026-02-01"]
      )
    );

    await runDashboardZap("add a chart of loss since 2015", D);

    expect(fetchZapPlan).toHaveBeenCalledWith(
      "add a chart of loss since 2015",
      {
        page: "dashboard",
        dashboard_id: D,
      }
    );
    expect(addWidget).toHaveBeenCalledWith(D, {
      ...CHART.args.widget,
      insight_id: "i1",
    });
    const row = lastRow();
    expect(row.outcome).toBe("done");
    expect(row.stepStatus).toEqual(["done"]);
    expect(row.stepEdits).toEqual([{ widget_ids: ["w1"], section_ids: [] }]);
    expect(row.state).toMatchObject({
      dataset_id: 4,
      start_date: "2015-01-01",
      end_date: "2025-12-31",
      context_layer: "primary_forest",
      last_widget_ids: ["w1"],
      last_section_ids: null,
    });
    expect(useZapDashboardStore.getState().status).toBe("done");
    expect(
      dashboardCurrent(useZapDashboardStore.getState().rows, D)
    ).toMatchObject({
      dataset_id: 4,
      last_widget_ids: ["w1"],
      page: "dashboard",
    });
  });

  it("sends the area of the dashboard never: the planner has it", () => {
    const current = dashboardCurrent(
      [{ ...lastRowFixture(), state: STATE }],
      D
    );
    expect(current.area).toBeUndefined();
  });

  it("adds a template section and keeps its section and widget ids", async () => {
    fetchZapPlan.mockResolvedValue(plan([TEMPLATE]));
    applyAnalysisTemplate.mockResolvedValue({
      dashboard: { id: D },
      section_id: "s1",
      widget_ids: ["w5", "w6"],
      warnings: ["One widget was left out."],
    });

    await runDashboardZap("add the drivers analysis", D);

    const row = lastRow();
    expect(row.stepEdits[0]).toEqual({
      widget_ids: ["w5", "w6"],
      section_ids: ["s1"],
    });
    expect(row.warnings).toEqual(["One widget was left out."]);
    expect(setQueryData).toHaveBeenCalled();
  });

  it("adds imagery from the recipe token with no mosaic call", async () => {
    fetchZapPlan.mockResolvedValue(plan([IMAGERY]));
    addWidget.mockResolvedValue(dashboard(["w7", "map", null, "2026-03-01"]));

    await runDashboardZap("add recent imagery", D);

    expect(addWidget).toHaveBeenCalledWith(D, IMAGERY.args.widget);
    expect(lastRow().stepEdits[0].widget_ids).toEqual(["w7"]);
  });

  it("adds a widget again for a new period and keeps the old one", async () => {
    fetchZapPlan.mockResolvedValue(plan([PERIOD]));
    runAnalysis.mockResolvedValue({ id: "i2" });
    addWidget.mockResolvedValue(
      dashboard(
        ["w1", "insight", "i1", "2026-01-01"],
        ["w2", "insight", "i2", "2026-02-01"]
      )
    );

    await runDashboardZap("that chart for 2020", D);

    expect(deleteWidget).not.toHaveBeenCalled();
    expect(lastRow().stepEdits[0].widget_ids).toEqual(["w2"]);
    expect(lastRow().state).toMatchObject({ start_date: "2020-01-01" });
  });

  it("stops at a failed step and skips the steps after it", async () => {
    fetchZapPlan.mockResolvedValue(plan([CHART, MAP]));
    runAnalysis.mockRejectedValue(new Error("analysis failed"));

    await runDashboardZap("chart and map of loss", D);

    const row = lastRow();
    expect(row.outcome).toBe("failed");
    expect(row.error).toBe("analysis failed");
    expect(row.stepStatus).toEqual(["failed", "skipped"]);
    expect(row.state).toEqual(row.before);
    expect(addWidget).not.toHaveBeenCalled();
  });

  it("records a plan with no steps as no change", async () => {
    fetchZapPlan.mockResolvedValue(
      plan([], { notes: ["Use the page controls."] })
    );

    await runDashboardZap("delete everything", D);

    expect(lastRow().outcome).toBe("no-change");
    expect(canUndoDashboard(useZapDashboardStore.getState().rows)).toBe(false);
  });

  it("shows the error when the plan fails", async () => {
    fetchZapPlan.mockRejectedValue(new Error("Zap failed (500)"));

    await runDashboardZap("add a chart", D);

    expect(useZapDashboardStore.getState()).toMatchObject({
      status: "error",
      error: "Zap failed (500)",
      rows: [],
    });
  });
});

describe("undoDashboardZap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  async function ran(step: ZapDashboardStep) {
    fetchZapPlan.mockResolvedValue(plan([step]));
    await runDashboardZap("edit", D);
  }

  it("removes the widget that a chart step added, and the row", async () => {
    runAnalysis.mockResolvedValue({ id: "i1" });
    addWidget.mockResolvedValue(
      dashboard(["w1", "insight", "i1", "2026-02-01"])
    );
    await ran(CHART);

    await undoDashboardZap();

    expect(deleteWidget).toHaveBeenCalledWith(D, "w1");
    expect(useZapDashboardStore.getState()).toMatchObject({
      rows: [],
      status: "idle",
    });
  });

  it("removes a template section with its widgets", async () => {
    applyAnalysisTemplate.mockResolvedValue({
      dashboard: { id: D },
      section_id: "s1",
      widget_ids: ["w5"],
      warnings: [],
    });
    await ran(TEMPLATE);

    await undoDashboardZap();

    expect(deleteSection).toHaveBeenCalledWith(D, "s1", true);
  });

  it("puts a moved widget back with the undo patch", async () => {
    await ran(MOVE);
    expect(updateWidget).toHaveBeenCalledWith(D, "w1", { section_id: "s9" });

    await undoDashboardZap();

    expect(updateWidget).toHaveBeenLastCalledWith(D, "w1", {
      section_id: null,
      position: 2,
    });
  });

  it("puts the old names back", async () => {
    await ran(RENAME_SECTION);
    await undoDashboardZap();
    expect(updateSection).toHaveBeenLastCalledWith(D, "s9", { title: "Fires" });

    await ran(RENAME_DASHBOARD);
    await undoDashboardZap();
    expect(renameDashboard).toHaveBeenLastCalledWith(D, "Pará");
  });

  it("takes back the last edit only, one undo at a time", async () => {
    await ran(MOVE);
    await ran(RENAME_SECTION);

    await undoDashboardZap();

    expect(updateSection).toHaveBeenLastCalledWith(D, "s9", { title: "Fires" });
    // The move stays: only its own run called the endpoint.
    expect(updateWidget).toHaveBeenCalledTimes(1);
    expect(useZapDashboardStore.getState().rows).toHaveLength(1);
  });

  it("shows the error and removes the row when undo fails", async () => {
    await ran(MOVE);
    updateWidget.mockRejectedValueOnce(new Error("Widget not found"));

    await undoDashboardZap();

    expect(useZapDashboardStore.getState()).toMatchObject({
      rows: [],
      status: "error",
      error: "Undo failed: Widget not found",
    });
  });
});

/** A row with the fields that `dashboardCurrent` reads. */
function lastRowFixture() {
  return {
    id: "r",
    prompt: "p",
    plan: plan([]),
    before: {},
    state: {},
    stepStatus: [],
    outcome: "done" as const,
    error: null,
    warnings: [],
    stepEdits: [],
  };
}
