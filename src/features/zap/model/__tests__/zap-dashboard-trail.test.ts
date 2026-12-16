import { describe, expect, it } from "vitest";

import type { ZapDashboardStep, ZapPlan } from "../zap-plan";
import {
  addDashboardRow,
  canUndoRow,
  editedIds,
  EMPTY_DASHBOARD_TRAIL,
  loadDashboardTrail,
  saveDashboardTrail,
  type ZapDashboardRow,
} from "../zap-dashboard-trail";
import { loadTrail, saveTrail, TRAIL_LIMIT } from "../zap-trail";

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, v),
  };
}

/** A storage that throws on each call, as in a private window. */
const brokenStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
} as unknown as Storage;

const CHART: ZapDashboardStep = {
  kind: "add_chart",
  title: "Add chart: Tree cover loss",
  detail: "2015–2025",
  args: {
    dashboard_id: "d1",
    dataset_name: "Tree cover loss",
    analyze: {
      aois: [{ source: "gadm", src_id: "BRA.14_1", subtype: "state-province" }],
      dataset_id: 4,
      start_date: "2015-01-01",
      end_date: "2025-12-31",
    },
    widget: { widget_type: "insight", config: {} },
  },
};

const TEMPLATE: ZapDashboardStep = {
  kind: "add_template",
  title: "Add section: Tree cover loss and its drivers",
  detail: "",
  args: { dashboard_id: "d1", template: "forest-loss-drivers", args: {} },
};

function row(
  prompt: string,
  change: Partial<ZapDashboardRow> = {},
  steps: ZapDashboardStep[] = [CHART]
): ZapDashboardRow {
  const plan: ZapPlan = { steps, decisions: [], notes: [] };
  return {
    id: prompt,
    prompt,
    plan,
    before: { page: "dashboard", dashboard_id: "d1" },
    state: { page: "dashboard", dashboard_id: "d1" },
    stepStatus: steps.map(() => "done"),
    outcome: "done",
    error: null,
    warnings: [],
    stepEdits: steps.map(() => ({ widget_ids: ["w1"], section_ids: [] })),
    ...change,
  };
}

describe("dashboard trail storage", () => {
  it("keeps one trail for each dashboard, apart from the map trail", () => {
    const storage = memoryStorage();
    saveDashboardTrail("d1", { rows: [row("one")] }, storage);
    saveDashboardTrail("d2", { rows: [row("two"), row("three")] }, storage);
    saveTrail({ base: null, rows: [{ id: "m" } as never], index: 0 }, storage);

    expect(loadDashboardTrail("d1", storage).rows.map((r) => r.prompt)).toEqual(
      ["one"]
    );
    expect(loadDashboardTrail("d2", storage).rows).toHaveLength(2);
    expect(loadTrail(storage).rows).toHaveLength(1);

    saveDashboardTrail("d1", EMPTY_DASHBOARD_TRAIL, storage);
    expect(loadDashboardTrail("d1", storage)).toEqual(EMPTY_DASHBOARD_TRAIL);
    expect(loadDashboardTrail("d2", storage).rows).toHaveLength(2);
    expect(loadTrail(storage).rows).toHaveLength(1);
  });

  it("keeps the ids of what each step added", () => {
    const storage = memoryStorage();
    const stepEdits = [
      { widget_ids: ["w1"], section_ids: [] },
      { widget_ids: ["w2"], section_ids: ["s1"] },
    ];
    saveDashboardTrail(
      "d1",
      { rows: [row("one", { stepEdits }, [CHART, TEMPLATE])] },
      storage
    );

    const [stored] = loadDashboardTrail("d1", storage).rows;
    expect(stored.stepEdits).toEqual(stepEdits);
    expect(editedIds(stored)).toEqual({
      widget_ids: ["w1", "w2"],
      section_ids: ["s1"],
    });
  });

  it(`keeps the last ${TRAIL_LIMIT} rows`, () => {
    let trail = EMPTY_DASHBOARD_TRAIL;
    for (let i = 0; i < TRAIL_LIMIT + 3; i++) {
      trail = addDashboardRow(trail, row(`p${i}`));
    }

    expect(trail.rows).toHaveLength(TRAIL_LIMIT);
    expect(trail.rows[0].prompt).toBe("p3");
  });

  it("works in memory when storage is not available", () => {
    expect(() =>
      saveDashboardTrail("d1", { rows: [row("one")] }, brokenStorage)
    ).not.toThrow();
    expect(loadDashboardTrail("d1", brokenStorage)).toEqual(
      EMPTY_DASHBOARD_TRAIL
    );
    expect(loadDashboardTrail("d1", null)).toEqual(EMPTY_DASHBOARD_TRAIL);
  });

  it("ignores a stored value that is not a trail", () => {
    const storage = memoryStorage();
    storage.setItem("gnw:zap-dashboard-trail:d1", "{not json");
    expect(loadDashboardTrail("d1", storage)).toEqual(EMPTY_DASHBOARD_TRAIL);
    storage.setItem(
      "gnw:zap-dashboard-trail:d1",
      JSON.stringify({ version: 9, rows: [] })
    );
    expect(loadDashboardTrail("d1", storage)).toEqual(EMPTY_DASHBOARD_TRAIL);
  });
});

describe("canUndoRow", () => {
  it("takes back a row with a step that ran", () => {
    expect(canUndoRow(row("one"))).toBe(true);
    expect(
      canUndoRow(
        row("one", { outcome: "failed", stepStatus: ["done", "failed"] }, [
          CHART,
          TEMPLATE,
        ])
      )
    ).toBe(true);
  });

  it("does not take back a row that changed nothing or still runs", () => {
    expect(canUndoRow(undefined)).toBe(false);
    expect(canUndoRow(row("one", { outcome: "no-change" }, []))).toBe(false);
    expect(canUndoRow(row("one", { stepStatus: ["failed"] }))).toBe(false);
    expect(
      canUndoRow(row("one", { outcome: "running", stepStatus: ["done"] }))
    ).toBe(false);
  });
});
