// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The card's toaster import reaches a .tsx module boundary — stub it.
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

// The chart body is WidgetMessage's contract, not the module's — stub it to a
// marker so these tests assert structure without mounting echarts.
// It names the first and last day of the rows it got, so a test can read the
// period a chart was trimmed to.
vi.mock("@/app/components/WidgetMessage", () => ({
  default: ({
    widget,
  }: {
    widget: { title: string; data: unknown; xAxis: string };
  }) => {
    const rows = Array.isArray(widget.data)
      ? (widget.data as Record<string, unknown>[])
      : [];
    return (
      <div
        data-testid="widget-message"
        data-rows={rows.length}
        data-first={String(rows[0]?.[widget.xAxis])}
        data-last={String(rows[rows.length - 1]?.[widget.xAxis])}
      >
        {widget.title}
      </div>
    );
  },
}));

// Map bodies need WebGL — never rendered here, but keep the import inert.
vi.mock("../DashboardMapWidget", () => ({ default: () => null }));

import useNetFluxViewStore from "@/src/features/net-flux/model/net-flux-view-store";
import DashboardInsightModule from "../DashboardInsightModule";
import type { DashboardWidget } from "../../api/schemas";
import {
  INTEGRATED_ALERTS_DATASET_ID,
  withChartShown,
  withChartTitle,
  withSummaryShown,
} from "../../lib/widgets";

function chart(overrides: Record<string, unknown> = {}) {
  return {
    id: "c-1",
    position: 0,
    title: "Disturbance alerts trend",
    chart_type: "line",
    x_axis: "year",
    y_axis: "area_ha",
    series_fields: null,
    chart_data: [{ year: 2020, area_ha: 5 }],
    ...overrides,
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
    insight: {
      id: "ins-1",
      insight_text: "There were 1,055 disturbance alerts.",
      // Provenance present ⇒ the AI-assisted caption (mirrors WidgetMessage).
      codeact_parts: [{ type: "code", content: "df.plot()" }],
      charts: [
        chart(),
        chart({ id: "c-2", position: 1, title: "Alerts by month" }),
      ],
    },
    ...overrides,
  };
}

function renderModule({
  widget: w = widget(),
  sectionTemplate,
  isOwner = true,
  onUpdateConfig = vi.fn(),
  onRemove = vi.fn(),
  onToggleSize = vi.fn(),
  print = false,
}: {
  widget?: DashboardWidget;
  sectionTemplate?: string;
  isOwner?: boolean;
  print?: boolean;
  onUpdateConfig?: (config: Record<string, unknown>) => void;
  onRemove?: () => void;
  onToggleSize?: () => void;
} = {}) {
  const view = render(
    <ChakraProvider value={defaultSystem}>
      <DashboardInsightModule
        widget={w}
        sectionTemplate={sectionTemplate}
        isOwner={isOwner}
        isDouble
        print={print}
        onArmDrag={() => {}}
        onToggleSize={onToggleSize}
        onUpdateConfig={onUpdateConfig}
        onRemove={onRemove}
      />
    </ChakraProvider>
  );
  return { ...view, onUpdateConfig, onRemove, onToggleSize };
}

/** The chart body the stubbed WidgetMessage rendered, or null. */
const shownChart = () =>
  screen.queryByTestId("widget-message")?.textContent ?? null;

describe("DashboardInsightModule", () => {
  // Chakra's confirm dialog restores focus a tick after it unmounts. Left
  // pending, that restore lands inside the next test and blurs whatever it
  // just focused — which silently cancels an in-progress rename.
  afterEach(() => new Promise((resolve) => setTimeout(resolve, 0)));

  // Module-level singleton: a DETAIL choice would otherwise leak between tests.
  beforeEach(() => useNetFluxViewStore.setState({ detailByGroup: {} }));

  it("renders one card: the first chart, the summary and the AI caption", () => {
    renderModule();
    expect(
      screen.getByText(/There were 1,055 disturbance alerts\./)
    ).toBeTruthy();
    // The shared InsightCaption badge, as on workspace insight cards.
    expect(screen.getByText(/AI-ASSISTED/)).toBeTruthy();
    // One chart on show — not one card per chart.
    expect(screen.getAllByTestId("widget-message")).toHaveLength(1);
    // The header names the chart on show, beside the body's own title.
    expect(shownChart()).toBe("Disturbance alerts trend");
    expect(screen.getAllByText("Disturbance alerts trend")).toHaveLength(2);
  });

  it("pages through the insight's charts", () => {
    renderModule();
    expect(screen.getByText("1 of 2 charts")).toBeTruthy();
    expect(screen.getByLabelText("Previous chart")).toHaveProperty(
      "disabled",
      true
    );

    fireEvent.click(screen.getByLabelText("Next chart"));
    expect(shownChart()).toBe("Alerts by month");
    expect(screen.getByText("2 of 2 charts")).toBeTruthy();
    expect(screen.getByLabelText("Next chart")).toHaveProperty(
      "disabled",
      true
    );

    fireEvent.click(screen.getByLabelText("Previous chart"));
    expect(shownChart()).toBe("Disturbance alerts trend");
  });

  it("omits the pager for a single-chart insight", () => {
    renderModule({
      widget: widget({
        insight: {
          id: "ins-1",
          insight_text: "There were 1,055 disturbance alerts.",
          codeact_parts: null,
          charts: [chart()],
        },
      }),
    });
    expect(screen.queryByLabelText("Next chart")).toBe(null);
  });

  it("keeps a chart on show when the page it was on is hidden", () => {
    // Hiding the last chart while it is the one on show must not leave the
    // card blank — the pager clamps back into the shown set.
    const { rerender } = renderModule();
    fireEvent.click(screen.getByLabelText("Next chart"));
    expect(shownChart()).toBe("Alerts by month");

    rerender(
      <ChakraProvider value={defaultSystem}>
        <DashboardInsightModule
          widget={widget({ config: { chartIds: ["c-1"] } })}
          isOwner
          isDouble
          onArmDrag={() => {}}
          onToggleSize={() => {}}
          onUpdateConfig={() => {}}
          onRemove={() => {}}
        />
      </ChakraProvider>
    );
    expect(shownChart()).toBe("Disturbance alerts trend");
  });

  it("shows the curated caption when the insight has no generation provenance", () => {
    renderModule({
      widget: widget({
        insight: {
          id: "ins-1",
          insight_text: "There were 1,055 disturbance alerts.",
          codeact_parts: null,
          charts: [chart()],
        },
      }),
    });
    expect(screen.getByText(/SOURCE DATA/)).toBeTruthy();
    expect(screen.queryByText(/AI-ASSISTED/)).toBe(null);
  });

  it("names the recorded dataset in the curated caption", () => {
    renderModule({
      widget: widget({
        insight: {
          id: "ins-1",
          insight_text: "There were 1,055 disturbance alerts.",
          codeact_parts: null,
          charts: [chart()],
          analysis_inputs: [
            {
              areas: [{ name: "Pará", source: "gadm", src_id: "BRA.14" }],
              dataset_id: INTEGRATED_ALERTS_DATASET_ID,
              dataset_name: "Integrated alerts",
              pulled_start_date: "2025-01-01",
              pulled_end_date: "2025-06-30",
              canopy_cover: null,
            },
          ],
        },
      }),
    });
    expect(
      screen.getByRole("button", { name: "Integrated alerts" })
    ).toBeTruthy();
  });

  it("hides the summary when config says so", () => {
    renderModule({ widget: widget({ config: { summaryHidden: true } }) });
    expect(screen.queryByText(/There were 1,055 disturbance alerts\./)).toBe(
      null
    );
    expect(shownChart()).toBe("Disturbance alerts trend");
  });

  it("renders the summary alone when every chart is hidden", () => {
    renderModule({ widget: widget({ config: { chartIds: [] } }) });
    expect(
      screen.getByText(/There were 1,055 disturbance alerts\./)
    ).toBeTruthy();
    expect(screen.queryAllByTestId("widget-message")).toHaveLength(0);
    expect(screen.queryByText(/use Customize/i)).toBe(null);
  });

  it("shows the all-hidden placeholder for owners when summary and charts are hidden", () => {
    renderModule({
      widget: widget({ config: { chartIds: [], summaryHidden: true } }),
    });
    expect(screen.getByText(/hidden/i)).toBeTruthy();
  });

  describe("an LGMS analysis", () => {
    // The four charts `charts/lgms.py` returns, with the backend chart UUIDs
    // a dashboard widget carries (not the `{insightId}-chart-{n}` ids the map
    // workspace groups by).
    const lgmsWidget = () =>
      widget({
        insight: {
          id: "ins-lgms",
          insight_text: "",
          codeact_parts: [],
          charts: [
            chart({
              id: "c-tree",
              position: 0,
              title: "Net GHG Flux — Annual Average",
              chart_type: "hierarchical-bar",
              x_axis: "",
              y_axis: "",
              chart_data: [
                { id: "total", parent_id: null, avg_emissions: 4_000_000 },
              ],
            }),
            chart({
              id: "c-full",
              position: 1,
              title: "Net GHG Flux — Full Detail",
              chart_type: "stacked-bar-with-line",
              chart_data: [{ year: 2020, tree_loss_emissions: 1 }],
            }),
            chart({
              id: "c-category",
              position: 2,
              title: "Net GHG Flux by Category",
              chart_type: "stacked-bar-with-line",
              chart_data: [{ year: 2020, vegetation_emissions: 1 }],
            }),
            chart({
              id: "c-summary",
              position: 3,
              title: "Net GHG Flux Summary",
              chart_type: "stacked-bar-with-line",
              chart_data: [{ year: 2020, land_use_emissions: 1 }],
            }),
          ],
        },
      });

    it("pages through two cards, the three roll-ups folded into one", () => {
      renderModule({ widget: lgmsWidget() });

      expect(screen.getByText("1 of 2 charts")).toBeTruthy();
      expect(shownChart()).toBe("Net GHG Flux — Annual Average");

      fireEvent.click(screen.getByLabelText("Next chart"));
      // Category leads the roll-ups: it is what the fold shows by default.
      expect(shownChart()).toBe("Net GHG Flux by Category");
      expect(screen.getByText("2 of 2 charts")).toBeTruthy();
    });

    it("offers the DETAIL pill on the roll-up card, reading the lead roll-up", () => {
      renderModule({ widget: lgmsWidget() });
      fireEvent.click(screen.getByLabelText("Next chart"));
      // The pill's accessible name carries the selection; the menu itself is
      // Ark's and is exercised by the shared Pill, not here.
      expect(
        screen.getByRole("button", { name: "DETAIL: Category" })
      ).toBeTruthy();
    });

    it("swaps the folded card when another roll-up is selected", async () => {
      renderModule({ widget: lgmsWidget() });
      fireEvent.click(screen.getByLabelText("Next chart"));

      // What the DETAIL pill does on select. The store is the contract between
      // the pill (inside the card) and this shell, which is why it exists.
      useNetFluxViewStore.getState().selectDetail("w-1", "c-full");

      await waitFor(() =>
        expect(shownChart()).toBe("Net GHG Flux — Full Detail")
      );
      expect(screen.getByRole("button", { name: "DETAIL: Full" })).toBeTruthy();
      // Still two cards: the pill chooses within the fold, it doesn't unfold.
      expect(screen.getByText("2 of 2 charts")).toBeTruthy();
    });

    it("prints every roll-up, each under its own DETAIL", () => {
      renderModule({ widget: lgmsWidget(), print: true });

      expect(
        screen.getAllByTestId("widget-message").map((c) => c.textContent)
      ).toEqual([
        "Net GHG Flux — Annual Average",
        "Net GHG Flux — Full Detail",
        "Net GHG Flux by Category",
        "Net GHG Flux Summary",
      ]);
      for (const detail of ["Full", "Category", "Summary"]) {
        expect(
          screen.getAllByRole("button", { name: `DETAIL: ${detail}` })
        ).toHaveLength(1);
      }
    });

    it("shows the tree card's MEASURE pill, which has no DETAIL of its own", () => {
      renderModule({ widget: lgmsWidget() });
      expect(
        screen.getByRole("button", { name: "MEASURE: Gross" })
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^DETAIL/ })).toBeNull();
    });

    it("keeps all four charts in the Customize menu", async () => {
      renderModule({ widget: lgmsWidget() });
      fireEvent.click(screen.getByRole("button", { name: "Customize" }));

      for (const title of [
        "Net GHG Flux — Annual Average",
        "Net GHG Flux — Full Detail",
        "Net GHG Flux by Category",
        "Net GHG Flux Summary",
      ]) {
        expect(
          await screen.findByRole("checkbox", { name: `Chart · ${title}` })
        ).toBeTruthy();
      }
    });
  });

  it("shows the not-available placeholder when the insight is missing", () => {
    renderModule({ widget: widget({ insight: null }) });
    expect(screen.getByText("This analysis is not available.")).toBeTruthy();
  });

  it("hides owner controls from non-owners", () => {
    renderModule({ isOwner: false });
    expect(screen.queryByLabelText("Remove from dashboard")).toBe(null);
    expect(screen.queryByLabelText("Drag to reposition")).toBe(null);
    expect(screen.queryByRole("button", { name: "Customize" })).toBe(null);
    // The chart body and its pager stay: paging is reading, not editing.
    expect(shownChart()).toBe("Disturbance alerts trend");
    expect(screen.getByLabelText("Next chart")).toBeTruthy();
  });

  it("removes the whole widget through the analysis confirm dialog", async () => {
    const { onRemove } = renderModule();
    fireEvent.click(screen.getByLabelText("Remove from dashboard"));
    // The analysis copy, not the card's generic "Remove widget?".
    expect(await screen.findByText("Remove analysis?")).toBeTruthy();
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("renames the chart on show", async () => {
    const { onUpdateConfig } = renderModule();
    fireEvent.click(screen.getByLabelText("Next chart"));
    fireEvent.click(screen.getByLabelText("Rename widget"));
    const input = (await screen.findByLabelText(
      "Widget title"
    )) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Monthly alerts" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onUpdateConfig).toHaveBeenCalledWith(
      withChartTitle({}, "c-2", "Monthly alerts")
    );
  });

  it("customize menu toggles summary and charts via config patches", async () => {
    const config = { chartIds: ["c-1"] };
    const { onUpdateConfig } = renderModule({ widget: widget({ config }) });
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    // All charts are listed, hidden ones included.
    const hiddenRow = await screen.findByRole("checkbox", {
      name: "Chart · Alerts by month",
    });
    fireEvent.click(hiddenRow);
    await waitFor(() =>
      expect(onUpdateConfig).toHaveBeenCalledWith(
        withChartShown(config, "c-2", ["c-1", "c-2"])
      )
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: "AI generated summary" })
    );
    await waitFor(() =>
      expect(onUpdateConfig).toHaveBeenCalledWith(
        withSummaryShown(config, false)
      )
    );
  });

  it("has no Customize menu for a single chart with no summary", () => {
    renderModule({
      widget: widget({
        insight: {
          id: "ins-1",
          insight_text: null,
          codeact_parts: [],
          charts: [chart({ title: "Integrated alerts" })],
        },
      }),
    });
    expect(shownChart()).toBe("Integrated alerts");
    expect(screen.queryByRole("button", { name: "Customize" })).toBe(null);
    // Removing the widget is still the X.
    expect(screen.getByLabelText("Remove from dashboard")).toBeTruthy();
  });

  it("names the lost arrangement when removing a customised module", async () => {
    renderModule({
      widget: widget({ config: { titles: { "c-1": "Renamed" } } }),
    });
    fireEvent.click(screen.getByLabelText("Remove from dashboard"));
    expect(
      await screen.findByText(/layout and visibility changes are lost/i)
    ).toBeTruthy();
  });

  it("omits the lost-arrangement line for an untouched module", async () => {
    renderModule();
    fireEvent.click(screen.getByLabelText("Remove from dashboard"));
    expect(await screen.findByText("Remove analysis?")).toBeTruthy();
    expect(screen.queryByText(/layout and visibility changes are lost/i)).toBe(
      null
    );
  });

  describe("the alerts chart's period pills", () => {
    /** The nrt-monitoring chart: a row for each of the 30 days to 16 October. */
    const alertsWidget = () =>
      widget({
        insight: {
          id: "ins-1",
          insight_text: "",
          codeact_parts: [],
          charts: [
            chart({
              title: "Integrated alerts",
              chart_type: "stacked-bar",
              x_axis: "alert_date",
              dataset_id: 11,
              chart_data: Array.from({ length: 30 }, (_, i) => ({
                alert_date: new Date(Date.UTC(2026, 8, 17 + i))
                  .toISOString()
                  .slice(0, 10),
              })),
            }),
          ],
        },
      });
    const shownPeriod = () => {
      const body = screen.getByTestId("widget-message");
      return [Number(body.dataset.rows), body.dataset.first, body.dataset.last];
    };
    const pill = (name: string) => screen.getByRole("button", { name });

    it("shows the last 30 days by default and trims to a pill's days", () => {
      renderModule({
        widget: alertsWidget(),
        sectionTemplate: "nrt-monitoring",
      });
      expect(pill("Last 30 days").getAttribute("aria-pressed")).toBe("true");
      expect(shownPeriod()).toEqual([30, "2026-09-17", "2026-10-16"]);

      fireEvent.click(pill("Last week"));
      expect(pill("Last week").getAttribute("aria-pressed")).toBe("true");
      expect(shownPeriod()).toEqual([7, "2026-10-10", "2026-10-16"]);

      fireEvent.click(pill("Last 2 weeks"));
      expect(shownPeriod()).toEqual([14, "2026-10-03", "2026-10-16"]);
    });

    it("takes custom dates inside the chart's 30 days", async () => {
      renderModule({
        widget: alertsWidget(),
        sectionTemplate: "nrt-monitoring",
      });
      fireEvent.click(pill("Last week"));
      fireEvent.click(pill("Custom"));
      expect(pill("Custom").getAttribute("aria-pressed")).toBe("true");
      // The dates open on the range on show.
      const start = await screen.findByLabelText("Custom period start");
      expect((start as HTMLInputElement).value).toBe("2026-10-10");

      fireEvent.change(start, { target: { value: "2026-10-01" } });
      expect(shownPeriod()).toEqual([16, "2026-10-01", "2026-10-16"]);
      // Before the chart's first day: ignored, as a half-typed year is.
      fireEvent.change(start, { target: { value: "2026-09-01" } });
      expect(shownPeriod()).toEqual([16, "2026-10-01", "2026-10-16"]);
    });

    it("has no pills outside a Near real-time monitoring section", () => {
      renderModule({ widget: alertsWidget() });
      expect(screen.queryByRole("button", { name: "Last week" })).toBe(null);
      expect(shownPeriod()).toEqual([30, "2026-09-17", "2026-10-16"]);
    });

    it("prints the whole period with no pills", () => {
      renderModule({
        widget: alertsWidget(),
        sectionTemplate: "nrt-monitoring",
        print: true,
      });
      expect(screen.queryByRole("button", { name: "Last week" })).toBe(null);
    });
  });

  describe("the fires chart's period pills", () => {
    /** The fires-nrt-monitoring chart: a row for each of the 30 days to 13 December. */
    const firesWidget = () =>
      widget({
        insight: {
          id: "ins-1",
          insight_text: "",
          codeact_parts: [],
          charts: [
            chart({
              title: "VIIRS fire alerts",
              chart_type: "stacked-bar",
              x_axis: "alert_date",
              y_axis: "alert_count",
              dataset_id: 13,
              chart_data: Array.from({ length: 30 }, (_, i) => ({
                alert_date: new Date(Date.UTC(2026, 10, 14 + i))
                  .toISOString()
                  .slice(0, 10),
              })),
            }),
          ],
        },
      });
    const shownPeriod = () => {
      const body = screen.getByTestId("widget-message");
      return [Number(body.dataset.rows), body.dataset.first, body.dataset.last];
    };
    const pill = (name: string) => screen.getByRole("button", { name });

    it("offers the integrated chart's pills, Last 30 days on by default, and trims to a pill's days", () => {
      renderModule({
        widget: firesWidget(),
        sectionTemplate: "fires-nrt-monitoring",
      });
      const pills = within(screen.getByRole("group", { name: "Chart period" }))
        .getAllByRole("button")
        .map((button) => [
          button.textContent,
          button.getAttribute("aria-pressed"),
        ]);
      expect(pills).toEqual([
        ["Last 30 days", "true"],
        ["Last 2 weeks", "false"],
        ["Last week", "false"],
        ["Custom", "false"],
      ]);
      expect(shownPeriod()).toEqual([30, "2026-11-14", "2026-12-13"]);

      fireEvent.click(pill("Last week"));
      expect(pill("Last week").getAttribute("aria-pressed")).toBe("true");
      expect(shownPeriod()).toEqual([7, "2026-12-07", "2026-12-13"]);

      fireEvent.click(pill("Last 2 weeks"));
      expect(shownPeriod()).toEqual([14, "2026-11-30", "2026-12-13"]);

      fireEvent.click(pill("Last 30 days"));
      expect(shownPeriod()).toEqual([30, "2026-11-14", "2026-12-13"]);
    });

    it("has no pills outside a fires section", () => {
      renderModule({ widget: firesWidget() });
      expect(screen.queryByRole("button", { name: "Last week" })).toBe(null);
      expect(shownPeriod()).toEqual([30, "2026-11-14", "2026-12-13"]);

      cleanup();
      renderModule({
        widget: firesWidget(),
        sectionTemplate: "post-2020-forest-loss",
      });
      expect(screen.queryByRole("button", { name: "Last week" })).toBe(null);
    });

    it("prints the whole period with no pills", () => {
      renderModule({
        widget: firesWidget(),
        sectionTemplate: "fires-nrt-monitoring",
        print: true,
      });
      expect(screen.queryByRole("button", { name: "Last 30 days" })).toBe(null);
      expect(shownPeriod()).toEqual([30, "2026-11-14", "2026-12-13"]);
    });
  });
});
