import { describe, it, expect } from "vitest";

import {
  chartTitleOverride,
  dashboardWidgetToInsightWidgets,
  findCuratedWidgetForDataset,
  firstAlertsWidgetId,
  hasDashboardContent,
  hasWidgetCustomization,
  unresolvedPendingInsightWidgets,
  insightModule,
  isChartShown,
  isSummaryShown,
  moduleTitle,
  shownChartIds,
  topLevelWidgetSize,
  widgetText,
  noteSource,
  withChartHidden,
  withChartShown,
  withChartTitle,
  withSize,
  withSummaryShown,
  withText,
  withWidgetTitle,
} from "../widgets";
import {
  DashboardWidgetResponseSchema,
  type Dashboard,
  type DashboardWidget,
} from "../../api/schemas";

function chart(overrides: Record<string, unknown> = {}) {
  return {
    id: "c-1",
    position: 0,
    title: "Annual tree cover loss",
    chart_type: "bar",
    x_axis: "year",
    y_axis: "loss_ha",
    series_fields: null,
    chart_data: [{ year: 2020, loss_ha: 5 }],
    ...overrides,
  };
}

function defaultInsight() {
  return {
    id: "ins-1",
    insight_text: "Loss rose 12%.",
    codeact_parts: null,
    charts: [chart()],
  };
}

function widget(overrides: Partial<DashboardWidget> = {}): DashboardWidget {
  return {
    id: "w-1",
    position: 0,
    widget_type: "insight",
    insight_id: "ins-1",
    config: {},
    created_at: "2026-07-03T14:10:00",
    insight: defaultInsight(),
    ...overrides,
  };
}

// One recorded tree cover loss pull, as the backend sends it.
const tclPull = {
  areas: [{ name: "Acre, Brazil", source: "gadm", src_id: "BRA.1" }],
  dataset_id: 4,
  dataset_name: "Tree cover loss",
  pulled_start_date: "2001-01-01",
  pulled_end_date: "2024-12-31",
  canopy_cover: 30,
};

// The default fixture's insight, plus the pulls the backend recorded.
function insightWith(pulls: (typeof tclPull)[]) {
  return { ...defaultInsight(), analysis_inputs: pulls };
}

describe("withSize", () => {
  it("withSize preserves the other config keys (config is replaced whole)", () => {
    expect(withSize({ default_view: "chart", title: "T" }, "double")).toEqual({
      default_view: "chart",
      title: "T",
      size: "double",
    });
  });
});

describe("topLevelWidgetSize", () => {
  const size = (widget_type: string, config: Record<string, unknown> = {}) =>
    topLevelWidgetSize({ widget_type, config });

  it("spans both columns by default for insight, map and alert list widgets", () => {
    for (const type of ["insight", "map", "alerts", "fire_alerts"]) {
      expect(size(type)).toBe("double");
      expect(size(type, { size: "garbage" })).toBe("double");
    }
  });

  it("is a single column by default for every other kind", () => {
    expect(size("text")).toBe("single");
    expect(size("future")).toBe("single");
  });

  it("honours an explicit size either way", () => {
    expect(size("map", { size: "single" })).toBe("single");
    expect(size("text", { size: "double" })).toBe("double");
  });
});

describe("chartTitleOverride / withChartTitle", () => {
  it("reads a per-chart override and ignores blanks/missing", () => {
    expect(chartTitleOverride({}, "c-1")).toBeUndefined();
    expect(chartTitleOverride({ titles: { "c-1": "Renamed" } }, "c-1")).toBe(
      "Renamed"
    );
    expect(
      chartTitleOverride({ titles: { "c-1": "Renamed" } }, "c-2")
    ).toBeUndefined();
    expect(
      chartTitleOverride({ titles: { "c-1": "   " } }, "c-1")
    ).toBeUndefined();
  });

  it("sets the override, preserving other config keys and sibling titles", () => {
    expect(
      withChartTitle({ size: "double", titles: { "c-1": "A" } }, "c-2", "B")
    ).toEqual({ size: "double", titles: { "c-1": "A", "c-2": "B" } });
  });

  it("clears the override on a blank name and drops the empty titles key", () => {
    expect(
      withChartTitle({ size: "double", titles: { "c-1": "A" } }, "c-1", "  ")
    ).toEqual({ size: "double" });
  });
});

describe("withWidgetTitle", () => {
  it("sets config.title and preserves other keys", () => {
    expect(
      withWidgetTitle({ dataset: { tile_url: "x" } }, "Forest loss")
    ).toEqual({ dataset: { tile_url: "x" }, title: "Forest loss" });
  });

  it("clears config.title on a blank name", () => {
    expect(withWidgetTitle({ title: "Old", size: "double" }, "")).toEqual({
      size: "double",
    });
  });
});

describe("dashboardWidgetToInsightWidgets", () => {
  it("pivots a long-format daily alerts chart into one series per confidence", () => {
    const [card] = dashboardWidgetToInsightWidgets(
      widget({
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: null,
          charts: [
            chart({
              chart_type: "line",
              x_axis: "alert_date",
              y_axis: "area_ha",
              color_field: "alert_confidence",
              chart_data: [
                {
                  alert_date: "2026-09-11",
                  alert_confidence: "high",
                  area_ha: 3,
                },
                {
                  alert_date: "2026-09-11",
                  alert_confidence: "low",
                  area_ha: 1,
                },
                {
                  alert_date: "2026-09-12",
                  alert_confidence: "low",
                  area_ha: 2,
                },
              ],
            }),
          ],
        },
      })
    );
    expect(card.seriesFields).toEqual(["high", "low"]);
    expect(card.data).toEqual([
      { alert_date: "2026-09-11", high: 3, low: 1 },
      { alert_date: "2026-09-12", low: 2 },
    ]);
  });

  it("returns [] for a hidden insight or no charts", () => {
    expect(dashboardWidgetToInsightWidgets(widget({ insight: null }))).toEqual(
      []
    );
    expect(
      dashboardWidgetToInsightWidgets(
        widget({
          insight: { id: "i", insight_text: null, charts: [] },
        })
      )
    ).toEqual([]);
  });

  it("maps API chart fields to the InsightWidget shape", () => {
    const [card] = dashboardWidgetToInsightWidgets(widget());
    expect(card).toMatchObject({
      id: "c-1",
      type: "bar",
      title: "Annual tree cover loss",
      description: "Loss rose 12%.",
      data: [{ year: 2020, loss_ha: 5 }],
      xAxis: "year",
      yAxis: "loss_ha",
    });
    expect(card.seriesFields).toBeUndefined();
  });

  describe("registry colours, from the wire", () => {
    // What GET /api/dashboards/:id sends, parsed the way the page parses it.
    const parsed = (chartOverrides: Record<string, unknown>) =>
      DashboardWidgetResponseSchema.parse({
        ...widget(),
        insight: { ...widget().insight, charts: [chart(chartOverrides)] },
      });

    it("carries a curated chart's colours onto its card", () => {
      const colorMap = {
        "Natural forest": "#246E24",
        "Other tree cover": "#DC6C9A",
      };
      const divergentColors = { positive: "#8c510a", negative: "#01665e" };
      const [card] = dashboardWidgetToInsightWidgets(
        parsed({
          chart_type: "stacked-bar",
          color_map: colorMap,
          series_color: "#DC6C9A",
          divergent_colors: divergentColors,
        })
      );
      expect(card).toMatchObject({
        colorMap,
        seriesColor: "#DC6C9A",
        divergentColors,
      });
    });

    it("keeps the colours on a chart the user renamed", () => {
      // A manual rename is a title override in the widget config; the
      // insight, and so its colours, is untouched.
      const colorMap = {
        "Natural forest": "#246E24",
        "Other tree cover": "#DC6C9A",
      };
      const wire = parsed({ chart_type: "stacked-bar", color_map: colorMap });
      const [card] = dashboardWidgetToInsightWidgets({
        ...wire,
        config: withChartTitle(wire.config, "c-1", "Loss since 2021"),
      });
      expect(card).toMatchObject({ title: "Loss since 2021", colorMap });
    });

    it("leaves the colours off when the registry has none, so the local palette applies", () => {
      for (const wire of [
        { color_map: {}, series_color: null, divergent_colors: null },
        {},
      ]) {
        const [card] = dashboardWidgetToInsightWidgets(parsed(wire));
        expect(card).not.toHaveProperty("colorMap");
        expect(card).not.toHaveProperty("seriesColor");
        expect(card).not.toHaveProperty("divergentColors");
      }
    });

    it("drops a malformed colour rather than the whole insight", () => {
      const result = parsed({
        color_map: { "Natural forest": 5 },
        divergent_colors: { positive: "#8c510a" },
      });
      expect(result.insight).not.toBeNull();
      const [card] = dashboardWidgetToInsightWidgets(result);
      expect(card.data).toEqual([{ year: 2020, loss_ha: 5 }]);
      expect(card).not.toHaveProperty("colorMap");
      expect(card).not.toHaveProperty("divergentColors");
    });
  });

  it("sorts charts by position and applies narrative/title only to the first", () => {
    const cards = dashboardWidgetToInsightWidgets(
      widget({
        config: { title: "Renamed" },
        insight: {
          id: "ins-1",
          insight_text: "Narrative.",
          codeact_parts: null,
          charts: [
            chart({ id: "c-2", position: 1, title: "Second" }),
            chart({ id: "c-1", position: 0, title: "First" }),
          ],
        },
      })
    );
    expect(cards.map((c) => c.id)).toEqual(["c-1", "c-2"]);
    expect(cards[0].title).toBe("Renamed");
    expect(cards[0].description).toBe("Narrative.");
    expect(cards[1].title).toBe("Second");
    expect(cards[1].description).toBe("");
  });

  it("prefers a per-chart title override over config.title and the chart title", () => {
    const cards = dashboardWidgetToInsightWidgets(
      widget({
        config: {
          title: "First-chart override",
          titles: { "c-2": "Renamed B" },
        },
        insight: {
          id: "ins-1",
          insight_text: "Narrative.",
          codeact_parts: null,
          charts: [
            chart({ id: "c-1", position: 0, title: "First" }),
            chart({ id: "c-2", position: 1, title: "Second" }),
          ],
        },
      })
    );
    // c-1: no per-chart override, so the legacy first-chart config.title wins.
    expect(cards[0].title).toBe("First-chart override");
    // c-2: its per-chart override wins over the chart's own title.
    expect(cards[1].title).toBe("Renamed B");
  });

  it("falls back to table for unknown chart types", () => {
    const cards = dashboardWidgetToInsightWidgets(
      widget({
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: null,
          charts: [chart({ chart_type: "hexbin-3d" })],
        },
      })
    );
    expect(cards[0].type).toBe("table");
  });

  it("threads codeact provenance into generation", () => {
    const cards = dashboardWidgetToInsightWidgets(
      widget({
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: [{ type: "code_block", content: "cHJpbnQoKQ==" }],
          charts: [chart()],
        },
      })
    );
    expect(cards[0].generation?.codeact_parts).toHaveLength(1);
  });

  it("gives every card the insight's own recorded area, not the dashboard's", () => {
    // An insight added from another area must not wear this dashboard's name.
    const cards = dashboardWidgetToInsightWidgets(
      widget({
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: null,
          charts: [chart({ id: "c-1" }), chart({ id: "c-2", position: 1 })],
          analysis_inputs: [tclPull],
        },
      })
    );
    const recorded = {
      recorded: true,
      areas: [
        { name: "Acre, Brazil", ref: { source: "gadm", srcId: "BRA.1" } },
      ],
      datasets: [{ name: "Tree cover loss", id: 4 }],
      canopyCover: [30],
      years: [{ start: 2001, end: 2024 }],
    };
    expect(cards.map((c) => c.analysisInputs)).toEqual([recorded, recorded]);
  });

  it("marks a card whose insight recorded no inputs as not recorded", () => {
    const [card] = dashboardWidgetToInsightWidgets(widget());
    expect(card.analysisInputs).toEqual({ recorded: false });
  });
});

describe("widgetText", () => {
  it("returns the markdown body from config.text", () => {
    expect(widgetText({ text: "**Key Insights**\n\n- one" })).toBe(
      "**Key Insights**\n\n- one"
    );
  });

  it("returns null for missing, non-string or blank text", () => {
    expect(widgetText({})).toBeNull();
    expect(widgetText({ text: 42 })).toBeNull();
    expect(widgetText({ text: "   " })).toBeNull();
  });
});

describe("withText", () => {
  it("stores the markdown body under config.text, preserving other keys", () => {
    expect(withText({ size: "double" }, "## Note\n\n- one")).toEqual({
      size: "double",
      source: "user",
      text: "## Note\n\n- one",
    });
  });

  it("drops config.text when the body is blank so the placeholder shows", () => {
    expect(withText({ text: "old", size: "single" }, "   ")).toEqual({
      size: "single",
      source: "user",
    });
  });

  it("makes an edited template or agent note the owner's", () => {
    expect(withText({ text: "old", source: "template" }, "new").source).toBe(
      "user"
    );
    expect(withText({ text: "old" }, "new").source).toBe("user");
  });
});

describe("noteSource", () => {
  it("reads a template's or the owner's note from config.source", () => {
    expect(noteSource({ text: "x", source: "template" })).toBe("template");
    expect(noteSource({ text: "x", source: "user" })).toBe("user");
  });

  it("reads a note with no or an unknown source as AI-written", () => {
    expect(noteSource({ text: "x" })).toBe("ai");
    expect(noteSource({ text: "x", source: "agent" })).toBe("ai");
    expect(noteSource({ text: "x", source: 1 })).toBe("ai");
  });
});

describe("shownChartIds / isChartShown", () => {
  const all = ["c-1", "c-2", "c-3"];

  it("treats a config with no chartIds as all charts shown", () => {
    expect(shownChartIds({}, all)).toEqual(all);
    expect(isChartShown({}, "c-2", all)).toBe(true);
  });

  it("returns the explicit subset in insight-chart order", () => {
    expect(shownChartIds({ chartIds: ["c-3", "c-1"] }, all)).toEqual([
      "c-1",
      "c-3",
    ]);
    expect(isChartShown({ chartIds: ["c-1"] }, "c-2", all)).toBe(false);
  });
});

describe("withChartShown", () => {
  const all = ["c-1", "c-2", "c-3"];

  it("adds a chart to an explicit subset, ordered", () => {
    expect(withChartShown({ chartIds: ["c-1"] }, "c-3", all)).toEqual({
      chartIds: ["c-1", "c-3"],
    });
  });

  it("drops chartIds once every chart is shown", () => {
    expect(withChartShown({ chartIds: ["c-1", "c-2"] }, "c-3", all)).toEqual(
      {}
    );
  });

  it("is a no-op on an implicit-all config", () => {
    expect(withChartShown({}, "c-2", all)).toEqual({});
  });
});

describe("withChartHidden", () => {
  const all = ["c-1", "c-2", "c-3"];

  it("materialises the subset when hiding from implicit-all", () => {
    expect(withChartHidden({}, "c-2", all)).toEqual({
      chartIds: ["c-1", "c-3"],
    });
  });

  it("removes a chart from an explicit subset", () => {
    expect(withChartHidden({ chartIds: ["c-1", "c-2"] }, "c-1", all)).toEqual({
      chartIds: ["c-2"],
    });
  });

  it("keeps an empty subset when the last shown chart is hidden", () => {
    expect(withChartHidden({ chartIds: ["c-2"] }, "c-2", all)).toEqual({
      chartIds: [],
    });
  });

  it("preserves other config keys when hiding the last chart", () => {
    expect(
      withChartHidden({ chartIds: ["c-2"], summaryHidden: true }, "c-2", all)
    ).toEqual({ chartIds: [], summaryHidden: true });
  });
});

describe("isSummaryShown / withSummaryShown", () => {
  it("is shown unless summaryHidden is exactly true", () => {
    expect(isSummaryShown({})).toBe(true);
    expect(isSummaryShown({ summaryHidden: false })).toBe(true);
    expect(isSummaryShown({ summaryHidden: "yes" })).toBe(true);
    expect(isSummaryShown({ summaryHidden: true })).toBe(false);
  });

  it("withSummaryShown(false) sets the key, preserving other config keys", () => {
    expect(withSummaryShown({ chartIds: ["c-1"] }, false)).toEqual({
      chartIds: ["c-1"],
      summaryHidden: true,
    });
  });

  it("withSummaryShown(true) drops the key to keep configs tidy", () => {
    expect(
      withSummaryShown({ summaryHidden: true, size: "double" }, true)
    ).toEqual({ size: "double" });
    expect(withSummaryShown({}, true)).toEqual({});
  });
});

describe("moduleTitle", () => {
  it("prefers a non-blank config.title override", () => {
    expect(moduleTitle(widget({ config: { title: "Renamed" } }))).toBe(
      "Renamed"
    );
    expect(moduleTitle(widget({ config: { title: "   " } }))).toBe(
      "Annual tree cover loss"
    );
  });

  it("falls back to the first chart's title in position order, even when hidden", () => {
    const w = widget({
      config: { chartIds: ["c-2"] },
      insight: {
        id: "ins-1",
        insight_text: null,
        codeact_parts: null,
        charts: [
          chart({ id: "c-2", position: 1, title: "Second" }),
          chart({ id: "c-1", position: 0, title: "First" }),
        ],
      },
    });
    expect(moduleTitle(w)).toBe("First");
  });

  it('falls back to "Analysis" when there are no charts', () => {
    expect(moduleTitle(widget({ insight: null }))).toBe("Analysis");
    expect(
      moduleTitle(
        widget({
          insight: { id: "i", insight_text: null, charts: [] },
        })
      )
    ).toBe("Analysis");
  });
});

describe("insightModule", () => {
  it("assembles title, summary, shown cards and the full chart list", () => {
    const vm = insightModule(
      widget({
        config: { chartIds: ["c-2"], titles: { "c-2": "Renamed B" } },
        insight: {
          id: "ins-1",
          insight_text: "Narrative.",
          codeact_parts: null,
          charts: [
            chart({ id: "c-1", position: 0, title: "First" }),
            chart({ id: "c-2", position: 1, title: "Second" }),
          ],
        },
      })
    );
    expect(vm.title).toBe("First");
    expect(vm.summaryText).toBe("Narrative.");
    expect(vm.summaryShown).toBe(true);
    expect(vm.cards.map((c) => c.id)).toEqual(["c-2"]);
    expect(vm.cards[0].analysisInputs).toEqual({ recorded: false });
    expect(vm.allCharts).toEqual([
      { id: "c-1", title: "First", shown: false },
      { id: "c-2", title: "Renamed B", shown: true },
    ]);
  });

  it("reflects a hidden summary and blank narrative as empty text", () => {
    const vm = insightModule(
      widget({
        config: { summaryHidden: true },
        insight: {
          id: "ins-1",
          insight_text: "   ",
          codeact_parts: null,
          charts: [chart()],
        },
      })
    );
    expect(vm.summaryShown).toBe(false);
    expect(vm.summaryText).toBe("");
  });

  it("handles a missing insight with empty lists", () => {
    const vm = insightModule(widget({ insight: null }));
    expect(vm.title).toBe("Analysis");
    expect(vm.cards).toEqual([]);
    expect(vm.allCharts).toEqual([]);
  });

  it("offers Customize only when there is more than one piece to toggle", () => {
    const withPieces = (
      insight_text: string | null,
      charts: ReturnType<typeof chart>[],
      config: Record<string, unknown> = {}
    ) =>
      insightModule(
        widget({
          config,
          insight: { id: "ins-1", insight_text, codeact_parts: null, charts },
        })
      ).customizable;

    // A template's alerts chart: one chart, no summary — nothing to choose.
    expect(withPieces(null, [chart()])).toBe(false);
    expect(withPieces("   ", [chart()])).toBe(false);
    expect(withPieces("Narrative.", [chart()])).toBe(true);
    expect(withPieces(null, [chart(), chart({ id: "c-2", position: 1 })])).toBe(
      true
    );
  });

  it("keeps Customize when the only piece is hidden, so it can come back", () => {
    const vm = insightModule(
      widget({
        config: { chartIds: [] },
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: null,
          charts: [chart()],
        },
      })
    );
    expect(vm.customizable).toBe(true);
  });

  it("names the insight's one recorded dataset, even with every chart hidden", () => {
    // A module showing only its summary still captions it with the dataset.
    const vm = insightModule(
      widget({
        config: { chartIds: [] },
        insight: insightWith([tclPull]),
      })
    );
    expect(vm.cards).toEqual([]);
    expect(vm.dataset).toEqual({ id: 4, name: "Tree cover loss" });
  });

  it("names no dataset when the inputs are not recorded or hold several", () => {
    expect(insightModule(widget()).dataset).toBeUndefined();
    const several = insightModule(
      widget({
        insight: insightWith([
          tclPull,
          { ...tclPull, dataset_id: 3, dataset_name: "SBTN Natural Lands Map" },
        ]),
      })
    );
    expect(several.dataset).toBeUndefined();
  });

  it("derives curated from the generation provenance, like the cards do", () => {
    // The default fixture has no codeact parts.
    expect(insightModule(widget()).curated).toBe(true);
    const generated = widget({
      insight: {
        id: "ins-1",
        insight_text: "Loss rose 12%.",
        codeact_parts: [{ type: "code", content: "df.plot()" }],
        charts: [chart()],
      },
    });
    expect(insightModule(generated).curated).toBe(false);
  });
});

describe("findCuratedWidgetForDataset", () => {
  const curatedTcl = widget({
    id: "w-tcl",
    insight_id: "ins-tcl",
    insight: {
      id: "ins-tcl",
      insight_text: "",
      codeact_parts: [],
      charts: [
        chart({ id: "c-1", dataset_id: 4 }),
        chart({ id: "c-2", position: 1, dataset_id: 4 }),
      ],
    },
  });

  it("finds the curated widget whose charts all carry the dataset id", () => {
    expect(findCuratedWidgetForDataset([widget(), curatedTcl], 4)?.id).toBe(
      "w-tcl"
    );
  });

  it("returns undefined when no curated widget matches the dataset", () => {
    expect(findCuratedWidgetForDataset([curatedTcl], 5)).toBeUndefined();
  });

  it("ignores AI-generated insights even when their charts carry the id", () => {
    const generated = widget({
      insight: {
        id: "ins-ai",
        insight_text: "",
        codeact_parts: [{ type: "code_block", content: "ZGY=" }],
        charts: [chart({ dataset_id: 4 })],
      },
    });
    expect(findCuratedWidgetForDataset([generated], 4)).toBeUndefined();
  });

  it("ignores widgets with no insight, no charts, or charts without a dataset id", () => {
    const noInsight = widget({ insight: null });
    const noCharts = widget({
      insight: { id: "x", insight_text: "", codeact_parts: [], charts: [] },
    });
    const legacy = widget(); // curated by provenance, but charts lack dataset_id
    expect(
      findCuratedWidgetForDataset([noInsight, noCharts, legacy], 4)
    ).toBeUndefined();
  });

  it("ignores text widgets", () => {
    const text = widget({
      widget_type: "text",
      insight_id: null,
      insight: null,
      config: { text: "note" },
    });
    expect(findCuratedWidgetForDataset([text], 4)).toBeUndefined();
  });
});

describe("hasDashboardContent", () => {
  const empty: Dashboard = {
    id: "d1",
    user_id: "u1",
    name: "Pará",
    description: null,
    is_public: false,
    eligible_for_subscription: false,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    aois: [],
    sections: [],
    widgets: [],
  };
  const withWidget: Dashboard = {
    ...empty,
    widgets: [
      {
        id: "w1",
        position: 0,
        widget_type: "text",
        config: { text: "" },
        created_at: "2026-07-01T00:00:00Z",
      },
    ],
  };
  const withEmptySection: Dashboard = {
    ...empty,
    sections: [
      {
        id: "s1",
        title: "New section",
        description: null,
        position: 0,
        template: null,
        created_at: "2026-07-01T00:00:00Z",
      },
    ],
  };
  const owner = (pendingCount = 0) => ({ isOwner: true, pendingCount });

  it("shows the grid for real widgets, pending analyses, or both", () => {
    expect(hasDashboardContent(empty, owner())).toBe(false);
    expect(hasDashboardContent(withWidget, owner())).toBe(true);
    expect(hasDashboardContent(empty, owner(1))).toBe(true);
    expect(hasDashboardContent(withWidget, owner(3))).toBe(true);
  });

  it("shows the grid for an owner's empty section, as the grid keeps it", () => {
    expect(hasDashboardContent(withEmptySection, owner())).toBe(true);
    expect(
      hasDashboardContent(withEmptySection, { isOwner: false, pendingCount: 0 })
    ).toBe(false);
  });
});

describe("unresolvedPendingInsightWidgets", () => {
  const pendingTcl = {
    key: "d1:4",
    dashboardId: "d1",
    datasetId: 4,
    title: "Tree cover loss in Pará",
    datasetName: "Tree cover loss",
    chartCountHint: 2,
    startedAt: 1_000,
  };
  const curatedTcl = widget({
    id: "w-tcl",
    insight_id: "ins-tcl",
    insight: {
      id: "ins-tcl",
      insight_text: "",
      codeact_parts: [],
      charts: [chart({ dataset_id: 4 })],
    },
  });

  it("keeps an entry no widget has superseded", () => {
    expect(unresolvedPendingInsightWidgets([pendingTcl], [widget()])).toEqual([
      pendingTcl,
    ]);
  });

  it("drops an entry once a widget carries its insight id", () => {
    const landed = widget({ id: "w-new", insight_id: "ins-new" });
    expect(
      unresolvedPendingInsightWidgets(
        [{ ...pendingTcl, insightId: "ins-new" }],
        [landed]
      )
    ).toEqual([]);
  });

  it("drops an entry when a curated widget for its dataset is on the dashboard", () => {
    expect(unresolvedPendingInsightWidgets([pendingTcl], [curatedTcl])).toEqual(
      []
    );
  });

  it("keeps an entry when only an AI-generated widget covers the dataset", () => {
    const generated = widget({
      insight: {
        id: "ins-ai",
        insight_text: "",
        codeact_parts: [{ type: "code_block", content: "ZGY=" }],
        charts: [chart({ dataset_id: 4 })],
      },
    });
    expect(unresolvedPendingInsightWidgets([pendingTcl], [generated])).toEqual([
      pendingTcl,
    ]);
  });
});

describe("dashboardWidgetToInsightWidgets — chartIds filtering", () => {
  function twoChartWidget(config: Record<string, unknown>): DashboardWidget {
    return widget({
      config,
      insight: {
        id: "ins-1",
        insight_text: "",
        codeact_parts: null,
        charts: [
          chart({ id: "c-1", position: 0 }),
          chart({ id: "c-2", position: 1, title: "CO2" }),
        ],
      },
    });
  }

  it("renders only the shown charts", () => {
    const out = dashboardWidgetToInsightWidgets(
      twoChartWidget({ chartIds: ["c-2"] })
    );
    expect(out.map((c) => c.id)).toEqual(["c-2"]);
  });

  it("renders all charts when config has no chartIds", () => {
    const out = dashboardWidgetToInsightWidgets(twoChartWidget({}));
    expect(out.map((c) => c.id)).toEqual(["c-1", "c-2"]);
  });
});

describe("hasWidgetCustomization", () => {
  it("is false for a widget added whole and left alone", () => {
    expect(hasWidgetCustomization({})).toBe(false);
  });

  it("is true for each thing the with* helpers write", () => {
    // No helper writes `sizes` any more, but older configs carry it.
    expect(hasWidgetCustomization({ sizes: { "c-1": "double" } })).toBe(true);
    expect(hasWidgetCustomization(withChartTitle({}, "c-1", "Renamed"))).toBe(
      true
    );
    expect(hasWidgetCustomization(withSummaryShown({}, false))).toBe(true);
    expect(hasWidgetCustomization(withWidgetTitle({}, "Renamed"))).toBe(true);
    expect(hasWidgetCustomization(withSize({}, "double"))).toBe(true);
  });

  it("counts an all-hidden chart subset, which is an empty array", () => {
    const config = withChartHidden({ chartIds: ["c-1"] }, "c-1", ["c-1"]);
    expect(config.chartIds).toEqual([]);
    expect(hasWidgetCustomization(config)).toBe(true);
  });

  it("ignores keys the helpers clear back to their default", () => {
    expect(hasWidgetCustomization(withSummaryShown({}, true))).toBe(false);
    expect(hasWidgetCustomization(withWidgetTitle({}, "   "))).toBe(false);
    expect(hasWidgetCustomization({ sizes: {}, titles: {} })).toBe(false);
  });
});

describe("firstAlertsWidgetId", () => {
  const section = (id: string, position: number) => ({
    id,
    title: `Section ${id}`,
    description: null,
    position,
    template: null,
    created_at: "2026-07-01T00:00:00Z",
  });
  const alertsWidget = (
    id: string,
    sectionId: string | null,
    position: number
  ): DashboardWidget =>
    widget({
      id,
      widget_type: "alerts",
      section_id: sectionId,
      position,
      insight_id: null,
      insight: null,
    });
  const dashboard = (widgets: DashboardWidget[]): Dashboard => ({
    id: "d1",
    user_id: "u1",
    name: "Pará",
    description: null,
    is_public: false,
    eligible_for_subscription: false,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    aois: [],
    // Listed out of order: the grid sorts sections by position.
    sections: [section("s2", 1), section("s1", 0)],
    widgets,
  });

  it("finds the first alerts widget in the grid's order, not the array's", () => {
    expect(
      firstAlertsWidgetId(
        dashboard([
          alertsWidget("w-in-s2", "s2", 0),
          alertsWidget("w-s1-second", "s1", 1),
          widget({ id: "w-s1-first", section_id: "s1", position: 0 }),
          widget({ id: "w-top", section_id: null, position: 0 }),
        ])
      )
    ).toBe("w-s1-second");
  });

  it("puts the top-level widgets before every section", () => {
    expect(
      firstAlertsWidgetId(
        dashboard([
          alertsWidget("w-in-s1", "s1", 0),
          alertsWidget("w-top", null, 3),
        ])
      )
    ).toBe("w-top");
  });

  it("finds none on a dashboard without an alerts widget", () => {
    expect(firstAlertsWidgetId(dashboard([widget()]))).toBeUndefined();
  });

  // The banner and the alerts menu are about the integrated alerts, so a fire
  // alerts list ahead of the alerts list is never the one they link to.
  it("passes over fire alerts widgets", () => {
    const fires = (id: string, sectionId: string | null, position: number) => ({
      ...alertsWidget(id, sectionId, position),
      widget_type: "fire_alerts",
    });
    expect(
      firstAlertsWidgetId(
        dashboard([
          fires("w-fires", null, 0),
          alertsWidget("w-alerts", "s1", 0),
        ])
      )
    ).toBe("w-alerts");
    expect(
      firstAlertsWidgetId(dashboard([fires("w-fires", null, 0)]))
    ).toBeUndefined();
  });
});
