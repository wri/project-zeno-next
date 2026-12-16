import type { ZapCurrent, ZapPlan, ZapStepStatus } from "./zap-plan";
import { TRAIL_LIMIT } from "./zap-trail";

/**
 * What a dashboard request did:
 * - `running`: the steps run now.
 * - `done`: all steps are done.
 * - `failed`: a step failed. The steps before it stay applied.
 * - `no-change`: the plan has no steps.
 */
export type ZapEditOutcome = "running" | "done" | "failed" | "no-change";

/** The ids of the widgets and the sections that a step added or changed. */
export interface ZapEditIds {
  widget_ids: string[];
  section_ids: string[];
}

/**
 * One request on a dashboard. Undo takes back the last row, step by step,
 * from the ids in `stepEdits` and the `undo_patch` of the steps.
 */
export interface ZapDashboardRow {
  id: string;
  prompt: string;
  plan: ZapPlan;
  /** The `current` that the request sent. */
  before: ZapCurrent;
  /**
   * The state to send as `current` with the next request. After the steps
   * run, it holds the ids of the edit (`last_widget_ids`, `last_section_ids`).
   */
  state: ZapCurrent;
  stepStatus: ZapStepStatus[];
  outcome: ZapEditOutcome;
  /** The error of the step that failed. */
  error: string | null;
  /** The warnings of the steps, e.g. a template widget that was left out. */
  warnings: string[];
  /** The ids that each step added or changed, in the order of the steps. */
  stepEdits: ZapEditIds[];
}

/** The rows of one dashboard, oldest first. */
export interface ZapDashboardTrail {
  rows: ZapDashboardRow[];
}

export const EMPTY_DASHBOARD_TRAIL: ZapDashboardTrail = { rows: [] };

const KEY_PREFIX = "gnw:zap-dashboard-trail:";
// Version 3 drops the confirmation and keeps the ids of each step for undo.
// An older trail is dropped.
const TRAIL_VERSION = 3;

const trailKey = (dashboardId: string) => `${KEY_PREFIX}${dashboardId}`;

function sessionStore(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Reads the trail of one dashboard. Bad or missing data gives an empty trail. */
export function loadDashboardTrail(
  dashboardId: string,
  storage = sessionStore()
): ZapDashboardTrail {
  try {
    const raw = storage?.getItem(trailKey(dashboardId));
    if (!raw) return EMPTY_DASHBOARD_TRAIL;
    const stored = JSON.parse(raw) as Partial<ZapDashboardTrail> & {
      version?: number;
    };
    if (stored.version !== TRAIL_VERSION || !Array.isArray(stored.rows)) {
      return EMPTY_DASHBOARD_TRAIL;
    }
    // After a reload, no step runs: a row that was running stays as it is.
    return { rows: stored.rows.slice(-TRAIL_LIMIT) };
  } catch {
    return EMPTY_DASHBOARD_TRAIL;
  }
}

/** Writes the trail of one dashboard. Does nothing when storage fails. */
export function saveDashboardTrail(
  dashboardId: string,
  trail: ZapDashboardTrail,
  storage = sessionStore()
): void {
  try {
    if (trail.rows.length === 0) {
      storage?.removeItem(trailKey(dashboardId));
      return;
    }
    storage?.setItem(
      trailKey(dashboardId),
      JSON.stringify({ version: TRAIL_VERSION, rows: trail.rows })
    );
  } catch {
    // The trail stays in memory only.
  }
}

/** Adds a row at the end. A full trail drops its oldest row. */
export function addDashboardRow(
  trail: ZapDashboardTrail,
  row: ZapDashboardRow
): ZapDashboardTrail {
  return { rows: [...trail.rows, row].slice(-TRAIL_LIMIT) };
}

/** All the ids that the steps of a row added or changed. */
export function editedIds(row: ZapDashboardRow): ZapEditIds {
  return {
    widget_ids: row.stepEdits.flatMap((e) => e.widget_ids),
    section_ids: row.stepEdits.flatMap((e) => e.section_ids),
  };
}

/** True when undo can take back the row: a step of it changed the dashboard. */
export const canUndoRow = (row: ZapDashboardRow | undefined): boolean =>
  !!row && row.outcome !== "running" && row.stepStatus.includes("done");
