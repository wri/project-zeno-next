import { useMemo, useState } from "react";
import { Flex, IconButton, Text } from "@chakra-ui/react";
import { ArrowArcLeftIcon, ArrowArcRightIcon } from "@phosphor-icons/react";

import { useTranslation } from "@/src/shared/lib/i18n";

import InsightCaption from "@/app/components/InsightCaption";
import InsightChartPills, {
  hasChartPills,
} from "@/app/components/InsightChartPills";
import {
  collapseNetFluxRollups,
  netFluxRollups,
  useNetFluxDetail,
} from "@/src/features/net-flux";
import type { InsightWidget } from "@/src/entities/insight";
import type { DateRange } from "@/src/shared/lib/iso-date";
import type { DashboardWidget } from "../api/schemas";
import {
  alertsChartPeriod,
  alertsChartPresets,
  alertsChartRange,
  hasAlertsChartPills,
  rowsInPeriod,
  type AlertsChartPill,
} from "../lib/alertsChart";
import {
  hasWidgetCustomization,
  insightModule,
  withChartShown,
  withChartHidden,
  withChartTitle,
  withSummaryShown,
} from "../lib/widgets";
import AlertsChartPills from "./AlertsChartPills";
import DashboardModuleCustomizeMenu from "./DashboardModuleCustomizeMenu";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardWidgetDocument from "./DashboardWidgetDocument";
import RemoveAnalysisDialog from "./RemoveAnalysisDialog";

/**
 * One insight rendered as a single dashboard card — the same light-blue shell
 * every other widget draws (`DashboardWidgetCard`), never a white panel of
 * its own: the white belongs to the section around it.
 *
 * An insight usually carries several charts. They page through one shell,
 * first chart first, the way the map workspace pages through analyses —
 * rather than dealing one card per chart into the grid, which made an
 * analysis outweigh every other widget on the page. The narrative rides above
 * the chart body as the card's `intro`; the pager is its `footer`.
 *
 * An LGMS analysis is the one case where the pager shows fewer cards than the
 * widget has shown charts: its three time-series roll-ups fold into the one
 * the DETAIL pill selects, so the module reads as two charts rather than
 * four, as it does on the map. The Customize menu still lists all four —
 * which charts a widget holds stays the owner's business. An insight with a
 * single piece (one chart, no summary, like a template's alerts chart) has
 * nothing to customize, so it has no menu.
 *
 * The alerts chart of a Near real-time monitoring section carries period
 * pills (PZB-1566), and the fire alerts chart of a fires section its own
 * (PZB-1756): the card shows the stored rows of the pill's range, so a pill
 * never fetches. The pill is view state, never persisted, and the export
 * prints the whole period.
 *
 * In the export (`print`) there is no pager to page, so every shown chart
 * prints, one after another, with the narrative above the first.
 *
 * Mutation-agnostic on purpose: every config edit flows through
 * `onUpdateConfig` with a full config built by the `with*` helpers (the
 * backend replaces config whole), and `onRemove` deletes the widget. The
 * grid wires both to the optimistic dashboard mutations.
 */
export default function DashboardInsightModule({
  widget,
  sectionTemplate,
  isOwner,
  isDouble,
  print = false,
  onArmDrag,
  onToggleSize,
  onUpdateConfig,
  onRemove,
}: {
  widget: DashboardWidget;
  /** The template that built the widget's section, if one did. */
  sectionTemplate?: string;
  isOwner: boolean;
  /** The card's persisted column span. */
  isDouble: boolean;
  /** The export rendering (see `DashboardWidgetsGrid`). */
  print?: boolean;
  /** Pointer down on the header drag handle — starts the grid's drag gesture. */
  onArmDrag: (event: React.PointerEvent) => void;
  onToggleSize: () => void;
  /** Persist a widget config change (the full config to PATCH). */
  onUpdateConfig: (config: Record<string, unknown>) => void;
  /** Remove the whole widget from the dashboard. */
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // The chart on show, by position in the shown set.
  const [page, setPage] = useState(0);

  const vm = insightModule(widget);
  const showSummary = vm.summaryShown && vm.summaryText.length > 0;
  const allChartIds = vm.allCharts.map((c) => c.id);
  // The widget's charts are one analysis by construction, so the roll-ups are
  // found within this module and keyed on the widget (see `netFluxRollups`).
  const rollups = useMemo(() => netFluxRollups(vm.cards), [vm.cards]);
  const { selected } = useNetFluxDetail(widget.id, rollups);
  const cards = useMemo(
    () => collapseNetFluxRollups(vm.cards, selected?.id),
    [vm.cards, selected?.id]
  );
  const total = cards.length;
  // Hiding a chart can strand the pager past the end — clamp on the way out
  // rather than in an effect, so the card never paints an empty frame first.
  const index = Math.min(page, Math.max(total - 1, 0));
  const card = cards[index];
  const chartId = card?.id;

  // The alerts chart's period pill, the first of its template's presets
  // until one is picked, and the custom range once picked. Without presets
  // the chart gets no pills, so the pill is never read.
  const presets = alertsChartPresets(sectionTemplate);
  const [pill, setPill] = useState<AlertsChartPill>(
    presets?.[0].value ?? "custom"
  );
  const [custom, setCustom] = useState<DateRange>();
  const alertsPeriod =
    !print && card && hasAlertsChartPills(card, sectionTemplate)
      ? alertsChartPeriod(card)
      : null;
  const alertsRange = alertsPeriod
    ? alertsChartRange(pill, alertsPeriod, custom)
    : undefined;
  const rangeStart = alertsRange?.start;
  const rangeEnd = alertsRange?.end;
  // The card on show, trimmed to the pill's range. Kept by identity across
  // renders, so the chart reformats its rows only when the range changes.
  const shownCard = useMemo(
    () =>
      card && rangeStart && rangeEnd
        ? {
            ...card,
            data: rowsInPeriod(card.data, card.xAxis, {
              start: rangeStart,
              end: rangeEnd,
            }),
          }
        : card,
    [card, rangeStart, rangeEnd]
  );
  const periodPills =
    presets && alertsPeriod && alertsRange ? (
      <AlertsChartPills
        pill={pill}
        presets={presets}
        period={alertsPeriod}
        custom={custom}
        onPill={setPill}
        // The custom dates open on the range on show, so there is something
        // to adjust from.
        onCustomOpen={() => {
          if (!custom) setCustom(alertsRange);
          setPill("custom");
        }}
        onCustomChange={(range) => {
          setCustom(range);
          setPill("custom");
        }}
      />
    ) : null;

  const placeholder =
    vm.allCharts.length === 0
      ? t("dashboards.module.unavailable")
      : total === 0 && !showSummary && isOwner
        ? t("dashboards.module.allHidden")
        : undefined;

  // The narrative and the chart's pills ride above the chart body. On paper
  // the narrative leads the first chart only.
  const introFor = (
    chart: InsightWidget | undefined,
    withSummary: boolean,
    pills: React.ReactNode = null
  ) => {
    const summary = withSummary && showSummary;
    return summary || pills || (chart && hasChartPills(chart)) ? (
      <Flex direction="column" gap="8px" px={print ? 0 : "12px"} pb="12px">
        {summary && (
          <>
            {/* Same provenance rule as the chart card below, so the
                narrative never contradicts it. */}
            <InsightCaption curated={vm.curated} dataset={vm.dataset} />
            <Text fontSize="14px" lineHeight="20px" color="fg">
              {vm.summaryText}
            </Text>
          </>
        )}
        {/* The design puts these above the card, and the shell that
            hosts it is this module (DashboardWidgetCard mounts
            WidgetMessage `inWorkspace`, which suppresses them inline). */}
        {chart && (
          <InsightChartPills
            widget={chart}
            siblings={rollups}
            groupKey={widget.id}
            print={print}
          />
        )}
        {pills}
      </Flex>
    ) : null;
  };

  if (print) {
    return (
      <Flex direction="column" gap="24px">
        {/* Every shown chart, the net-flux roll-ups unfolded: paper has no
            DETAIL menu to reach the others. */}
        {(vm.cards.length > 0 ? vm.cards : [undefined]).map((chart, i) => (
          <DashboardWidgetDocument
            key={chart?.id ?? "no-chart"}
            title={chart?.title ?? vm.title}
            card={chart}
            placeholder={placeholder}
            isDouble={isDouble}
            intro={introFor(chart, i === 0)}
          />
        ))}
      </Flex>
    );
  }

  return (
    <>
      <DashboardWidgetCard
        // Keyed on the chart, so paging remounts the shell: the card holds its
        // own rename draft and full-screen state, and an in-flight rename left
        // over from the previous chart would show — and never reconcile — on
        // the next one.
        key={chartId ?? "no-chart"}
        // The card is the analysis: its title is the chart on show, so paging
        // renames the header the way the workspace does.
        title={card?.title ?? vm.title}
        card={shownCard}
        placeholder={placeholder}
        removeMode="widget"
        isOwner={isOwner}
        isDouble={isDouble}
        onArmDrag={onArmDrag}
        onToggleSize={onToggleSize}
        onRename={
          chartId
            ? (name) =>
                onUpdateConfig(withChartTitle(widget.config, chartId, name))
            : undefined
        }
        // Removal drops the whole widget, arrangement included, so it asks
        // with the module's own copy instead of the card's.
        onRequestRemove={() => setConfirmOpen(true)}
        onRemove={onRemove}
        headerActions={
          vm.customizable && (
            <DashboardModuleCustomizeMenu
              summaryAvailable={vm.summaryText.length > 0}
              summaryShown={vm.summaryShown}
              charts={vm.allCharts}
              onToggleSummary={(shown) =>
                onUpdateConfig(withSummaryShown(widget.config, shown))
              }
              onToggleChart={(chartId, shown) =>
                onUpdateConfig(
                  shown
                    ? withChartShown(widget.config, chartId, allChartIds)
                    : withChartHidden(widget.config, chartId, allChartIds)
                )
              }
            />
          )
        }
        intro={introFor(card, true, periodPills)}
        footer={
          total > 1 ? (
            <Flex
              align="center"
              justify="space-between"
              px="12px"
              py="8px"
              borderTopWidth="1px"
              borderColor="rgba(19,22,25,0.05)"
            >
              <IconButton
                aria-label={t("dashboards.module.previousChart")}
                title={t("dashboards.module.previousChart")}
                size="xs"
                variant="ghost"
                border="1px solid"
                borderColor="border.emphasized"
                disabled={index === 0}
                onClick={() => setPage(index - 1)}
              >
                <ArrowArcLeftIcon size={14} />
              </IconButton>
              <Text
                fontSize="12px"
                color="fg.muted"
                aria-live="polite"
                css={{ fontVariantNumeric: "tabular-nums" }}
              >
                {t("dashboards.module.chartCounter", {
                  index: index + 1,
                  total,
                })}
              </Text>
              <IconButton
                aria-label={t("dashboards.module.nextChart")}
                title={t("dashboards.module.nextChart")}
                size="xs"
                variant="ghost"
                border="1px solid"
                borderColor="border.emphasized"
                disabled={index === total - 1}
                onClick={() => setPage(index + 1)}
              >
                <ArrowArcRightIcon size={14} />
              </IconButton>
            </Flex>
          ) : null
        }
      />

      <RemoveAnalysisDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        customized={hasWidgetCustomization(widget.config)}
        onConfirm={onRemove}
      />
    </>
  );
}
