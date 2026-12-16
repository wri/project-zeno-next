import { queryClient } from "@/src/shared/api/query-client";
import { analysisService } from "@/src/features/analysis";
// Deep imports, not the dashboards barrel: the barrel exports the dashboard
// page, which mounts the chat panel, which mounts the zap panel.
import {
  addSection,
  addWidget,
  applyAnalysisTemplate,
  deleteSection,
  deleteWidget,
  renameDashboard,
  updateSection,
  updateWidget,
} from "@/src/features/dashboards/api/dashboards";
import type { Dashboard } from "@/src/features/dashboards/api/schemas";
import { dashboardKeys } from "@/src/features/dashboards/api/query-keys";

import { fetchZapPlan } from "../api/zap-client";
import useZapDashboardStore from "../model/zap-dashboard-store";
import {
  canUndoRow,
  editedIds,
  type ZapDashboardRow,
  type ZapEditIds,
} from "../model/zap-dashboard-trail";
import {
  isMapStep,
  type ZapAddChartArgs,
  type ZapCurrent,
  type ZapDashboardStep,
  type ZapWidgetBody,
} from "../model/zap-plan";
import { isZapBusy } from "./run-zap";

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** What one step did: the ids it added or changed and the warnings to show. */
interface StepResult {
  edited: Partial<ZapEditIds>;
  warnings?: string[];
}

type StepRunner<K extends ZapDashboardStep["kind"]> = (
  args: Extract<ZapDashboardStep, { kind: K }>["args"]
) => Promise<StepResult>;

/** The id of the newest widget of the response that matches. */
function newestWidgetId(
  dashboard: Dashboard,
  matches: (widget: Dashboard["widgets"][number]) => boolean
): string[] {
  const newest = dashboard.widgets
    .filter(matches)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return newest ? [newest.id] : [];
}

/** Adds a widget and shows the dashboard again. */
async function addMapWidget(
  dashboardId: string,
  widget: ZapWidgetBody
): Promise<StepResult> {
  const dashboard = await addWidget(dashboardId, widget);
  return {
    edited: {
      widget_ids: newestWidgetId(
        dashboard,
        (w) => w.widget_type === widget.widget_type
      ),
    },
  };
}

/** Runs an analysis of the planner and gives its insight id. */
async function analyze(
  body: ZapAddChartArgs["analyze"],
  datasetName: string
): Promise<string> {
  const [aoi] = body.aois;
  const insight = await analysisService.run({
    area: {
      name: aoi.src_id,
      source: aoi.source,
      srcId: aoi.src_id,
      subtype: aoi.subtype,
    },
    dataset: { id: body.dataset_id, name: datasetName },
    startDate: body.start_date,
    endDate: body.end_date,
    contextLayer: body.context_layer ?? undefined,
    canopyCover: body.canopy_cover ?? undefined,
  });
  return insight.id;
}

/**
 * One runner for each dashboard step kind (docs/zap-mode-plan.md, "Dashboard
 * step contract" in the backend repository). A new step kind needs its type
 * in `ZapDashboardStep`, a runner here and its words in `doneText`
 * (`zap-dashboard-trail`).
 */
const STEP_RUNNERS: { [K in ZapDashboardStep["kind"]]: StepRunner<K> } = {
  add_chart: async ({ dashboard_id, dataset_name, analyze: body, widget }) => {
    const insightId = await analyze(body, dataset_name);
    try {
      const dashboard = await addWidget(dashboard_id, {
        ...widget,
        insight_id: insightId,
      });
      return {
        edited: {
          widget_ids: newestWidgetId(
            dashboard,
            (w) => w.insight_id === insightId
          ),
        },
      };
    } catch (error) {
      // 409: the insight is on the dashboard already.
      if ((error as { status?: number }).status !== 409) throw error;
      return {
        edited: {},
        warnings: [`The ${dataset_name} chart is on the dashboard already.`],
      };
    }
  },

  add_map: ({ dashboard_id, widget }) => addMapWidget(dashboard_id, widget),

  add_template: async ({ dashboard_id, template, args }) => {
    const result = await applyAnalysisTemplate(dashboard_id, template, args);
    // The response has the expanded dashboard, so no refetch is necessary.
    queryClient.setQueryData(
      dashboardKeys.detail(dashboard_id),
      result.dashboard
    );
    return {
      edited: {
        section_ids: [result.section_id],
        widget_ids: result.widget_ids,
      },
      warnings: result.warnings,
    };
  },

  // The widget holds the recipe token: the browser draws the scenes from it.
  add_imagery: ({ dashboard_id, widget }) => addMapWidget(dashboard_id, widget),

  add_section: async ({ dashboard_id, section }) => {
    const dashboard = await addSection(dashboard_id, section.title);
    const newest = [...dashboard.sections].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    )[0];
    return { edited: { section_ids: newest ? [newest.id] : [] } };
  },

  move: async ({ dashboard_id, widget_id, patch }) => {
    // `patch.section_id` null moves the widget to the top level.
    await updateWidget(dashboard_id, widget_id, patch);
    return { edited: { widget_ids: [widget_id] } };
  },

  resize: async ({ dashboard_id, widget_id, patch }) => {
    // `patch.config` is the full config: the endpoint replaces it.
    await updateWidget(dashboard_id, widget_id, patch);
    return { edited: { widget_ids: [widget_id] } };
  },

  rename: async ({ dashboard_id, target_type, section_id, title, patch }) => {
    if (target_type === "dashboard") {
      await renameDashboard(
        dashboard_id,
        typeof patch.name === "string" ? patch.name : title
      );
      return { edited: {} };
    }
    if (!section_id) throw new Error("The plan names no section.");
    await updateSection(dashboard_id, section_id, patch);
    return { edited: { section_ids: [section_id] } };
  },

  change_period: async (args) => {
    const { dashboard_id, widget_id, widget } = args;
    // A chart: the analysis for the new period. If it fails, nothing changed.
    const insightId = args.analyze
      ? await analyze(args.analyze, args.dataset_name)
      : null;
    // The new widget, in the section of the old one. The old one stays.
    const dashboard = await addWidget(dashboard_id, {
      ...widget,
      ...(insightId ? { insight_id: insightId } : {}),
    });
    return {
      edited: {
        widget_ids: newestWidgetId(dashboard, (w) =>
          insightId
            ? w.insight_id === insightId
            : w.widget_type === widget.widget_type && w.id !== widget_id
        ),
      },
    };
  },
};

function runStep(step: ZapDashboardStep): Promise<StepResult> {
  const runner = STEP_RUNNERS[step.kind] as StepRunner<typeof step.kind>;
  return runner(step.args as never);
}

let rowCount = 0;
const newRowId = () => `${Date.now().toString(36)}-d${++rowCount}`;

/**
 * The `current` of a dashboard request: the state of the last edit, so
 * "and a map of it" adds the same data and "move that" has a target
 * (`last_widget_ids`, `last_section_ids`). It has no area: the planner uses
 * the area of the dashboard.
 */
export function dashboardCurrent(
  rows: ZapDashboardRow[],
  dashboardId: string
): ZapCurrent {
  const state: ZapCurrent = { ...rows.at(-1)?.state };
  delete state.area;
  return { ...state, page: "dashboard", dashboard_id: dashboardId };
}

const orNull = (ids: string[]) => (ids.length > 0 ? ids : null);

/** The dataset fields of a dashboard step, for the next `current`. */
function datasetOf(step: ZapDashboardStep): Partial<ZapCurrent> {
  const body =
    step.kind === "add_chart"
      ? step.args.analyze
      : step.kind === "change_period"
        ? (step.args.analyze ??
          (step.args.widget.config.dataset as Partial<ZapCurrent> | undefined))
        : step.kind === "add_map"
          ? (step.args.widget.config.dataset as Partial<ZapCurrent> | undefined)
          : undefined;
  if (!body) return {};
  return {
    dataset_id: body.dataset_id ?? null,
    start_date: body.start_date ?? null,
    end_date: body.end_date ?? null,
    context_layer: body.context_layer ?? null,
    canopy_cover: body.canopy_cover ?? null,
  };
}

/**
 * The state after the steps of a row ran (docs/zap-mode-plan.md, "State on
 * the frontend" in the backend repository): the dataset of the last step
 * that added data, and the ids that the endpoints returned. The planner does
 * not know the id of a new widget. When no step changed the dashboard, the
 * state is the state before the request.
 */
function stateAfterRun(row: ZapDashboardRow): ZapCurrent {
  if (!row.stepStatus.includes("done")) return row.before;
  let state: ZapCurrent = { ...row.before };
  row.plan.steps.forEach((step, i) => {
    if (row.stepStatus[i] === "done" && !isMapStep(step)) {
      state = { ...state, ...datasetOf(step) };
    }
  });
  const ids = editedIds(row);
  return {
    ...state,
    last_widget_ids: orNull(ids.widget_ids),
    last_section_ids: orNull(ids.section_ids),
  };
}

/** Shows the result of a step on the page, with no reload. */
function refreshDashboard(step: ZapDashboardStep, force = false): void {
  // A template step set the dashboard from its response.
  if (step.kind === "add_template" && !force) return;
  // A new name shows in the dashboard list too.
  const renamed =
    step.kind === "rename" && step.args.target_type === "dashboard";
  void queryClient.invalidateQueries({
    queryKey: renamed
      ? dashboardKeys.all
      : dashboardKeys.detail(step.args.dashboard_id),
  });
}

const NO_IDS: ZapEditIds = { widget_ids: [], section_ids: [] };

/**
 * Runs the steps of a row in order. A step that fails stops the run; the
 * steps before it stay applied and the steps after it are skipped. The page
 * shows each change when its step is done.
 */
async function runSteps(rowId: string): Promise<void> {
  const store = useZapDashboardStore.getState();
  const row = store.rows.find((r) => r.id === rowId);
  if (!row) return;
  store.setStatus("running");

  const record = (index: number, result: StepResult) =>
    store.updateRow(rowId, (r) => ({
      stepEdits: r.stepEdits.map((e, i) =>
        i === index ? { ...NO_IDS, ...result.edited } : e
      ),
      warnings: [...r.warnings, ...(result.warnings ?? [])],
    }));
  const finish = () => {
    store.updateRow(rowId, (r) => ({ state: stateAfterRun(r) }));
    store.setStatus("done");
  };

  for (const [index, step] of row.plan.steps.entries()) {
    if (isMapStep(step) || !(step.kind in STEP_RUNNERS)) {
      // A map step, or a step kind that this client does not know.
      store.setStep(rowId, index, "skipped");
      continue;
    }
    store.setStep(rowId, index, "running");
    try {
      const result = await runStep(step);
      record(index, result);
      store.setStep(rowId, index, "done");
      refreshDashboard(step);
    } catch (error) {
      store.setStep(rowId, index, "failed");
      store.updateRow(rowId, (r) => ({
        outcome: "failed",
        error: message(error),
        stepStatus: r.stepStatus.map((s, i) => (i > index ? "skipped" : s)),
      }));
      finish();
      return;
    }
  }
  store.updateRow(rowId, () => ({ outcome: "done" }));
  finish();
}

/**
 * Plans one prompt for a dashboard with `POST /api/zap`, adds it as a row of
 * the dashboard trail and runs its steps at once. Zap only adds and changes
 * the layout, and undo takes each step back, so no step waits for a
 * confirmation. The steps run outside React, so they continue when the
 * panel closes.
 */
export async function runDashboardZap(
  prompt: string,
  dashboardId: string
): Promise<void> {
  const store = useZapDashboardStore.getState();
  store.open(dashboardId);
  if (isZapBusy(useZapDashboardStore.getState().status)) return;
  const current = dashboardCurrent(
    useZapDashboardStore.getState().rows,
    dashboardId
  );
  store.start(prompt);

  try {
    const plan = await fetchZapPlan(prompt, current);
    const rowId = newRowId();
    const empty = plan.steps.length === 0;
    store.addRow({
      id: rowId,
      prompt,
      plan,
      before: current,
      state: current,
      stepStatus: plan.steps.map(() => "pending"),
      outcome: empty ? "no-change" : "running",
      error: null,
      warnings: [],
      stepEdits: plan.steps.map(() => NO_IDS),
    });
    if (empty) {
      store.setStatus("done");
      return;
    }
    await runSteps(rowId);
  } catch (error) {
    store.fail(message(error));
  }
}

/** Takes back one step that ran, with the endpoints that exist. */
async function undoStep(step: ZapDashboardStep, ids: ZapEditIds) {
  const { dashboard_id } = step.args;
  switch (step.kind) {
    case "add_chart":
    case "add_map":
    case "add_imagery":
    case "change_period":
      for (const id of ids.widget_ids) await deleteWidget(dashboard_id, id);
      return;
    case "add_section":
    case "add_template":
      // With its widgets: the widgets of a template came with it.
      for (const id of ids.section_ids) {
        await deleteSection(dashboard_id, id, true);
      }
      return;
    case "move":
    case "resize":
      await updateWidget(
        dashboard_id,
        step.args.widget_id,
        step.args.undo_patch
      );
      return;
    case "rename": {
      const { target_type, section_id, undo_patch, old_title } = step.args;
      if (target_type === "dashboard") {
        const name = undo_patch.name;
        await renameDashboard(
          dashboard_id,
          typeof name === "string" ? name : old_title
        );
      } else if (section_id) {
        await updateSection(dashboard_id, section_id, undo_patch);
      }
      return;
    }
  }
}

/** Whether undo can take back the last edit of the dashboard. */
export const canUndoDashboard = (rows: ZapDashboardRow[]): boolean =>
  canUndoRow(rows.at(-1));

/**
 * Takes back the last edit, its steps in reverse order, and removes its row.
 * Undo removes only what zap added and puts back the old layout and names.
 * If the user changed the dashboard after the edit, undo can fail: then the
 * error shows and the row is removed too, so the next undo goes on.
 */
export async function undoDashboardZap(): Promise<void> {
  const store = useZapDashboardStore.getState();
  const row = store.rows.at(-1);
  if (isZapBusy(store.status) || !row || !canUndoRow(row)) return;
  store.setStatus("running");
  const steps = row.plan.steps
    .map((step, i) => ({ step, i }))
    .filter(({ step, i }) => !isMapStep(step) && row.stepStatus[i] === "done")
    .reverse() as { step: ZapDashboardStep; i: number }[];
  try {
    for (const { step, i } of steps) {
      await undoStep(step, row.stepEdits[i] ?? NO_IDS);
      refreshDashboard(step, true);
    }
    store.removeRow(row.id);
    store.setStatus("idle");
  } catch (error) {
    for (const { step } of steps) refreshDashboard(step, true);
    store.removeRow(row.id);
    store.fail(`Undo failed: ${message(error)}`);
  }
}
