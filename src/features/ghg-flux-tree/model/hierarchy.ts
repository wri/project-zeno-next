import type { InsightWidget, TableRow } from "@/src/entities/insight";
import { i18n, type MessageKey } from "@/src/shared/lib/i18n";
import { lgmsClassLabel } from "@/src/shared/lib/lgms-classes";
import { mgToMt } from "@/src/shared/lib/units";

/**
 * The hierarchical GHG-flux node list, as the API serves it.
 *
 * Both value fields are *gross* at every level and `null` where the metric
 * structurally does not apply (organic soil and agriculture have no removals;
 * tree gain has no emissions). Removals arrive negative, so a node's net flux
 * is simply the sum of the two. Parent values come from the API as given —
 * nothing here re-derives a parent from its children.
 */
export interface FluxNode {
  id: string;
  parentId: string | null;
  /** The backend's own label; `nodeLabel` is the one to show. */
  label: string;
  /** Gross emissions, positive. Null when the metric doesn't apply. */
  avgEmissions: number | null;
  /** Gross removals, negative. Null when the metric doesn't apply. */
  avgRemovals: number | null;
}

/**
 * A node's name in the language on show. Read when it is drawn, not when the
 * rows are parsed: the parsed nodes are memoised, and rebuilding them for a
 * new language would reset which branches are open.
 */
export const nodeLabel = (node: FluxNode): string =>
  lgmsClassLabel(node.id, node.label);

export type FluxMeasure = "net" | "gross";

/**
 * This slice is the only producer of the chart type, so the type doubles as the
 * discriminator for its bespoke rendering path.
 */
export function isFluxTreeWidget(widget: InsightWidget): boolean {
  return widget.type === "hierarchical-bar";
}

/** A node paired with its position in the visible tree. */
export interface FluxRow {
  node: FluxNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  /** Gross emissions + gross removals; null when neither applies. */
  net: number | null;
}

/** Net flux for a node: the two gross figures summed (removals are negative). */
export function nodeNet(node: FluxNode): number | null {
  const { avgEmissions, avgRemovals } = node;
  if (avgEmissions == null && avgRemovals == null) return null;
  return (avgEmissions ?? 0) + (avgRemovals ?? 0);
}

/**
 * Which single-sided annotation a node warrants in the gross view — the design
 * labels these rows "emissions only" / "removals only" and draws `n/a` on the
 * empty side.
 */
export function singleSidedLabel(
  node: FluxNode
): "emissions only" | "removals only" | null {
  const hasEmissions = node.avgEmissions != null && node.avgEmissions !== 0;
  const hasRemovals = node.avgRemovals != null && node.avgRemovals !== 0;
  if (hasEmissions && !hasRemovals) return "emissions only";
  if (hasRemovals && !hasEmissions) return "removals only";
  return null;
}

function childrenByParent(nodes: FluxNode[]): Map<string | null, FluxNode[]> {
  const index = new Map<string | null, FluxNode[]>();
  for (const node of nodes) {
    const siblings = index.get(node.parentId);
    if (siblings) siblings.push(node);
    else index.set(node.parentId, [node]);
  }
  return index;
}

/**
 * Depth-first walk of the tree, emitting only rows whose ancestors are all
 * expanded. Node order within a level follows the order the API sent, so the
 * backend keeps control of presentation order.
 */
export function visibleRows(
  nodes: FluxNode[],
  expanded: ReadonlySet<string>
): FluxRow[] {
  const index = childrenByParent(nodes);
  const rows: FluxRow[] = [];

  const walk = (parentId: string | null, depth: number) => {
    for (const node of index.get(parentId) ?? []) {
      const children = index.get(node.id) ?? [];
      const isExpanded = expanded.has(node.id);
      rows.push({
        node,
        depth,
        hasChildren: children.length > 0,
        expanded: isExpanded,
        net: nodeNet(node),
      });
      if (children.length > 0 && isExpanded) walk(node.id, depth + 1);
    }
  };

  walk(null, 0);
  return rows;
}

/** Every node with children — the fully-expanded expansion set. */
export function expandableIds(nodes: FluxNode[]): string[] {
  const parents = new Set(
    nodes.map((n) => n.parentId).filter((id): id is string => id !== null)
  );
  return nodes.filter((n) => parents.has(n.id)).map((n) => n.id);
}

/** True when nothing is left to open — drives the "Full detail" suffix. */
export function isFullyExpanded(
  nodes: FluxNode[],
  expanded: ReadonlySet<string>
): boolean {
  return expandableIds(nodes).every((id) => expanded.has(id));
}

/** The tree's root nodes (the design shows a single "All land" root). */
export function rootNodes(nodes: FluxNode[]): FluxNode[] {
  return nodes.filter((n) => n.parentId === null);
}

/** The table's headers, by the raw column they name. */
const TABLE_COLUMNS: Record<string, MessageKey | undefined> = {
  label: "analysis.column.label",
  avg_emissions: "analysis.column.averageEmissions",
  avg_removals: "analysis.column.averageRemovals",
};

/**
 * Table display config for this chart's raw (untransformed) `chart_data`:
 * the backend's own `id`/`parent_id` columns are implementation detail, not
 * something a reader can act on, and the root ("All land") row reads as a
 * total — both were review feedback on the generic table rendering. The
 * tree (13 nodes) is shown on a single page: split across pages, children
 * lose sight of their parents.
 */
export function fluxTreeTableProps(): {
  hiddenColumns: string[];
  boldRowWhen: (row: TableRow) => boolean;
  pageSize: number;
  columnLabel: (column: string) => string | undefined;
  cellText: (row: TableRow, column: string) => string | undefined;
} {
  return {
    hiddenColumns: ["id", "parent_id"],
    boldRowWhen: (row) => !row.parent_id,
    pageSize: Infinity,
    columnLabel: (column) => {
      const key = TABLE_COLUMNS[column];
      return key && i18n.t(key);
    },
    // The rows name the classes as the tree does.
    cellText: (row, column) =>
      column === "label"
        ? lgmsClassLabel(String(row.id), String(row.label))
        : undefined,
  };
}

function readNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Backend flux fields arrive in Mg (metric tons); the domain model is Mt. */
function readMegatonnes(value: unknown): number | null {
  const parsed = readNumber(value);
  return parsed === null ? null : mgToMt(parsed);
}

/**
 * Anti-corruption layer for the chart's row shape. `chartsToWidgets` passes
 * `chart_data` through untouched, so rows arrive in the backend's snake_case;
 * this is the single place that knows those key names.
 */
export function parseFluxNodes(data: unknown): FluxNode[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== "string" || id === "") return [];
    const parentId = row.parent_id;
    return [
      {
        id,
        parentId: typeof parentId === "string" && parentId ? parentId : null,
        label: typeof row.label === "string" ? row.label : id,
        avgEmissions: readMegatonnes(row.avg_emissions),
        avgRemovals: readMegatonnes(row.avg_removals),
      },
    ];
  });
}
