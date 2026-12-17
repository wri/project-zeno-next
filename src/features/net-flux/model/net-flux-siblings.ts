import type { InsightWidget } from "@/src/entities/insight";
import { i18n, type MessageKey } from "@/src/shared/lib/i18n";

import { isNetFluxWidget, seriesClass } from "./net-flux-variants";

/**
 * The three LGMS time-series charts arrive as separate charts of one analysis,
 * grouped by their shared `insightId`. That ties the Full detail / Category /
 * Summary roll-ups together without the frontend having to match on titles.
 *
 * Returns null when the widget isn't one of these charts, or belongs to no
 * persisted insight — in which case it simply has no siblings and behaves as
 * its own entry.
 */
export function netFluxGroupKey(widget: InsightWidget): string | null {
  if (!isNetFluxWidget(widget)) return null;
  return widget.insightId ?? null;
}

interface DetailLevel {
  /** Classes only this roll-up has a series for. */
  classes: readonly string[];
  /** The DETAIL pill's option: the design prints "Full" against a caption of "· Full detail". */
  pill: MessageKey;
  /** The roll-up a group opens on. */
  isDefault?: boolean;
}

/**
 * The three roll-ups `LGMSChartGenerator` returns, in the DETAIL pill's
 * display order. Category is the default because it shows what drives the
 * flux at a glance, where Full detail's eleven series are too dense a first
 * read — so the default is a flag here rather than "first in order".
 *
 * A roll-up is told by the classes it breaks the flux into, not by its title:
 * the backend writes titles in the language of the user's profile.
 */
const DETAIL_LEVELS: readonly DetailLevel[] = [
  { classes: ["land_use"], pill: "analysis.flux.detail.summary" },
  {
    classes: ["vegetation", "soil"],
    pill: "analysis.flux.detail.category",
    isDefault: true,
  },
  {
    classes: [
      "tree_loss",
      "tree_gain",
      "trees_remaining_trees",
      "non_trees_remaining_non_trees",
      "mineral_soil",
      "organic_soil",
    ],
    pill: "analysis.flux.detail.full",
  },
];

function detailLevelOf(widget: InsightWidget): DetailLevel | undefined {
  const classes = widget.seriesFields?.map(seriesClass) ?? [];
  return DETAIL_LEVELS.find((level) =>
    level.classes.some((name) => classes.includes(name))
  );
}

/** Position in display order; unrecognised roll-ups sort last, in backend order. */
function detailRank(widget: InsightWidget): number {
  const level = detailLevelOf(widget);
  return level ? DETAIL_LEVELS.indexOf(level) : DETAIL_LEVELS.length;
}

function orderSiblings(group: InsightWidget[]): InsightWidget[] {
  return [...group].sort((a, b) => detailRank(a) - detailRank(b));
}

/**
 * The roll-up a group opens on: the default level if present, else the first
 * in display order. Order-independent, so callers needn't sort first.
 */
export function defaultNetFluxSibling(
  siblings: InsightWidget[]
): InsightWidget | undefined {
  return (
    siblings.find((w) => detailLevelOf(w)?.isDefault) ??
    orderSiblings(siblings)[0]
  );
}

/** Every chart sharing this widget's group, in display order. */
export function netFluxSiblings(
  insights: InsightWidget[],
  widget: InsightWidget
): InsightWidget[] {
  const key = netFluxGroupKey(widget);
  if (!key) return [widget];
  const group = insights.filter((w) => netFluxGroupKey(w) === key);
  return group.length > 0 ? orderSiblings(group) : [widget];
}

/**
 * The workspace's pager list with each net-flux group folded to a single
 * entry — the sibling currently selected by its DETAIL pill, defaulting to
 * the Category roll-up.
 *
 * Without this the three roll-ups would be three pager entries *and* three
 * DETAIL options, giving two competing ways to reach the same chart.
 */
export function collapseNetFluxSiblings(
  insights: InsightWidget[],
  selectedByGroup: Record<string, string>
): InsightWidget[] {
  const seen = new Set<string>();
  const out: InsightWidget[] = [];

  for (const widget of insights) {
    const key = netFluxGroupKey(widget);
    if (!key) {
      out.push(widget);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);

    const group = insights.filter((w) => netFluxGroupKey(w) === key);
    const selectedId = selectedByGroup[key];
    out.push(
      group.find((w) => w.id === selectedId) ??
        defaultNetFluxSibling(group) ??
        widget
    );
  }

  return out;
}

/**
 * The DETAIL pill's option for a roll-up. An unrecognised one reads as its
 * backend title: `title` is the display title all the roll-ups share.
 */
export function netFluxWidgetDetailPillLabel(widget: InsightWidget): string {
  const level = detailLevelOf(widget);
  return level ? i18n.t(level.pill) : (widget.backendTitle ?? widget.title);
}

/**
 * The net-flux roll-ups among the charts of ONE analysis, default detail
 * first (`orderSiblings`).
 *
 * The sibling functions above group the map workspace's charts by
 * `insightId`. The dashboard module and the Analyses pane already hold
 * exactly one analysis's charts, which makes that grouping step unnecessary.
 */
export function netFluxRollups(cards: InsightWidget[]): InsightWidget[] {
  return orderSiblings(cards.filter(isNetFluxWidget));
}

/**
 * One analysis's charts with its net-flux roll-ups folded to a single entry —
 * `selectedId` when it names one of them, else the lead roll-up. The folded
 * entry keeps the position of the first roll-up, so the reading order the
 * backend chose survives.
 *
 * The grouping-free counterpart of `collapseNetFluxSiblings`; see
 * `netFluxRollups` for why both exist.
 */
export function collapseNetFluxRollups(
  cards: InsightWidget[],
  selectedId?: string
): InsightWidget[] {
  const rollups = netFluxRollups(cards);
  if (rollups.length < 2) return cards;
  const selected = rollups.find((w) => w.id === selectedId) ?? rollups[0];

  let placed = false;
  const out: InsightWidget[] = [];
  for (const card of cards) {
    if (!isNetFluxWidget(card)) {
      out.push(card);
      continue;
    }
    if (placed) continue;
    placed = true;
    out.push(selected);
  }
  return out;
}
