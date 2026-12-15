import { Box, Flex, Table, VisuallyHidden } from "@chakra-ui/react";

import InsightCaption from "@/app/components/InsightCaption";
import type { AnalyzedDataset } from "@/src/entities/insight";
import {
  useLocale,
  useMessageText,
  useTranslation,
  type Locale,
  type Message,
  type MessageKey,
} from "@/src/shared/lib/i18n";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { Pill } from "@/src/shared/ui/Pill";
import { formatAlertDate, formatRangeCaps } from "../lib/alertsWidgets";
import {
  FIRE_ALERTS_PRESETS,
  FIRE_TIERS,
  fireAlertsPeriod,
  fireRowsSummary,
  formatDetections,
  type FireAlertDay,
  type FireAlertsChip,
  type FireAlertsConfidence,
} from "../lib/fireAlertsWidgets";
import { paginate } from "../lib/pagination";
import AlertsChartPills from "./AlertsChartPills";
import AlertsListFrame from "./AlertsListFrame";
import {
  BodyCell,
  HeaderCell,
  Kpi,
  type AlertsFailure,
} from "./alertsListParts";
import { ListPager, usePageFor } from "./ListPager";

const PAGE_SIZE = 10;

const CONFIDENCES = Object.keys(FIRE_TIERS) as FireAlertsConfidence[];

/** The count columns each choice shows: every level and the total, or High alone. */
const COUNT_COLUMNS: Record<
  FireAlertsConfidence,
  { field: keyof Omit<FireAlertDay, "date">; labelKey: MessageKey }[]
> = {
  all: [
    { field: "low", labelKey: "dashboards.fireAlertsList.column.low" },
    { field: "nominal", labelKey: "dashboards.fireAlertsList.column.nominal" },
    { field: "high", labelKey: "dashboards.fireAlertsList.column.high" },
    { field: "total", labelKey: "dashboards.fireAlertsList.column.total" },
  ],
  high: [{ field: "high", labelKey: "dashboards.fireAlertsList.column.high" }],
};

/** The line under the toolbar: the period on show, and what a detection is. */
function explainer(range: DateRange, locale: Locale): Message {
  return range.start === range.end
    ? {
        key: "dashboards.fireAlertsList.explainer.day",
        values: { date: formatAlertDate(range.start, locale) },
      }
    : {
        key: "dashboards.fireAlertsList.explainer.span",
        values: {
          start: formatAlertDate(range.start, locale),
          end: formatAlertDate(range.end, locale),
        },
      };
}

/**
 * What the pane has to show, settled once by the container: nothing yet, a
 * failure with no rows behind it, or rows for a period, possibly with a
 * failure above them (a wider window that did not load).
 */
export type FireAlertsListView =
  | { kind: "loading" }
  | { kind: "error"; failure: AlertsFailure }
  | {
      kind: "ready";
      /** The period the rows cover. */
      range: DateRange;
      /** The last complete day in the data; bounds the custom inputs. */
      latestAlertDate: string;
      failure?: AlertsFailure;
    };

/**
 * The headline over the list: the detections in the period on show and the
 * days that had any, in the choice on show (the facts the template's
 * description gives).
 */
function Headline({
  rows,
  confidence,
  range,
}: {
  rows: readonly FireAlertDay[];
  confidence: FireAlertsConfidence;
  range: DateRange;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const summary = fireRowsSummary(rows, confidence);
  return (
    <Flex py="4px" align="stretch" wrap="wrap" rowGap="8px">
      <Kpi
        name={t("dashboards.fireAlertsList.kpi.detections")}
        value={formatDetections(summary.detections, locale)}
        label={t("dashboards.fireAlertsList.kpi.detections.unit", {
          count: summary.detections,
        })}
        period={formatRangeCaps(range, locale)}
        tone="since"
        pr="24px"
      />
      <Box w="1px" bg="#DDE2F5" aria-hidden />
      <Kpi
        name={t("dashboards.fireAlertsList.kpi.days")}
        value={formatDetections(summary.daysWithDetections, locale)}
        label={t("dashboards.fireAlertsList.kpi.days.unit", {
          count: summary.daysWithDetections,
        })}
        period={t("dashboards.fireAlertsList.kpi.days.of", {
          total: summary.days,
        })}
        tone="since"
        px="24px"
      />
    </Flex>
  );
}

/**
 * The white card of the fire alerts widget, on the frame the integrated
 * alerts list draws: the curated caption, the headline figures, the period
 * chips with the Custom popover and the Confidence dropdown, an explainer,
 * then the table of every day in the period (a day without detections is a
 * result, so it is listed at zero) with its footer, and the map pane beside
 * it. No download and no land filter: the fire data has neither.
 * Presentational: the rows arrive filtered to the period, every choice goes
 * back up through a callback, and nothing here fetches.
 */
export default function DashboardFireAlertsList({
  view,
  isFetching,
  rows,
  dataset,
  chip,
  confidence,
  custom,
  mapPane,
  sideBySide,
  onChip,
  onConfidence,
  onCustomChange,
  onRetry,
}: {
  view: FireAlertsListView;
  /** A refetch in flight behind rows already on show (a widened window). */
  isFetching: boolean;
  /** Every day of the chosen period, newest first. */
  rows: readonly FireAlertDay[];
  /** The dataset the caption names. */
  dataset: AnalyzedDataset;
  chip: FireAlertsChip;
  confidence: FireAlertsConfidence;
  /** The committed custom range, once the Custom pill has been opened. */
  custom?: DateRange;
  /** The map pane, placed beside the table. */
  mapPane: React.ReactNode;
  /** Whether the map may sit beside the table (a full-width card); it still stacks in a narrow grid. */
  sideBySide: boolean;
  onChip: (chip: FireAlertsChip) => void;
  onConfidence: (confidence: FireAlertsConfidence) => void;
  onCustomChange: (range: DateRange) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const ready = view.kind === "ready";
  const range = ready ? view.range : undefined;

  const [page, setPage] = usePageFor(
    `${chip}|${confidence}|${range?.start}|${range?.end}`
  );
  const paged = paginate(rows, page, PAGE_SIZE);
  const summary = fireRowsSummary(rows, confidence);
  const figures = t("dashboards.fireAlertsList.summary", {
    days: summary.daysWithDetections,
    count: summary.detections,
  });
  const columns = COUNT_COLUMNS[confidence];
  const unit = t("dashboards.fireAlertsList.column.unit");

  return (
    <AlertsListFrame
      state={view}
      caption={<InsightCaption curated dataset={dataset} />}
      headline={
        range && <Headline rows={rows} confidence={confidence} range={range} />
      }
      toolbar={
        <>
          <AlertsChartPills
            pill={chip}
            presets={FIRE_ALERTS_PRESETS}
            period={ready ? fireAlertsPeriod(view.latestAlertDate) : undefined}
            custom={ready ? custom : undefined}
            labelKey="dashboards.fireAlertsList.period"
            disabled={!ready}
            onPill={onChip}
            onCustomOpen={() => onChip("custom")}
            onCustomChange={onCustomChange}
          />
          <Box w="1px" h="20px" bg="#DDE2F5" aria-hidden />
          <Pill
            variant="text"
            label={t("dashboards.alertsList.confidence")}
            value={confidence}
            options={CONFIDENCES.map((value) => ({
              value,
              label: t(FIRE_TIERS[value].labelKey),
            }))}
            onSelect={onConfidence}
          />
        </>
      }
      explainer={range && text(explainer(range, locale))}
      isFetching={isFetching}
      isEmpty={rows.length === 0}
      emptyText={t("dashboards.fireAlertsList.empty")}
      loadingLabel={t("dashboards.alertsList.loading")}
      table={
        <Table.Root
          size="sm"
          variant="line"
          bg="transparent"
          aria-label={t("dashboards.fireAlertsList.table")}
        >
          <Table.Header>
            <Table.Row>
              <HeaderCell>
                {t("dashboards.fireAlertsList.column.date")}
              </HeaderCell>
              {columns.map(({ field, labelKey }) => (
                <HeaderCell key={field} numeric>
                  {t(labelKey)}
                  <VisuallyHidden> {unit}</VisuallyHidden>
                </HeaderCell>
              ))}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {paged.items.map((row) => (
              <Table.Row key={row.date} bg="transparent">
                <BodyCell>{formatAlertDate(row.date, locale)}</BodyCell>
                {columns.map(({ field }) => (
                  <BodyCell key={field} numeric>
                    {formatDetections(row[field], locale)}
                  </BodyCell>
                ))}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      }
      footer={{
        summary:
          paged.totalPages > 1
            ? `${t("dashboards.fireAlertsList.showing", {
                start: (paged.page - 1) * PAGE_SIZE + 1,
                end: Math.min(paged.page * PAGE_SIZE, summary.days),
                total: summary.days,
              })} · ${figures}`
            : figures,
        pager: paged.totalPages > 1 && (
          <ListPager
            page={paged.page}
            totalPages={paged.totalPages}
            onPage={setPage}
          />
        ),
      }}
      mapPane={mapPane}
      sideBySide={sideBySide}
      onRetry={onRetry}
    />
  );
}
