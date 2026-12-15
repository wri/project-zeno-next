import { Box, Button, Flex, Table } from "@chakra-ui/react";
import { MapPinIcon } from "@phosphor-icons/react";

import InsightCaption from "@/app/components/InsightCaption";
import DownloadMenu from "@/src/shared/ui/DownloadMenu";
import { DATASET_CARD_BY_ID } from "@/app/constants/datasets";
import {
  useLocale,
  useMessageText,
  useTranslation,
  type Locale,
  type Message,
} from "@/src/shared/lib/i18n";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { Pill } from "@/src/shared/ui/Pill";
import {
  ALERTS_CHIP_KEYS,
  estimateAlertPoints,
  formatAlertDate,
  formatHa,
  formatRangeCaps,
  formatSinceDay,
  LAND_FILTER_KEYS,
  LOCATION_FORMATS,
  rowArea,
  rowsSummary,
  rowTierIds,
  sinceRange,
  TIERS,
  tierText,
  type AlertDay,
  type AlertLocationsFormat,
  type AlertsChip,
  type AlertsConfidence,
  type AlertsHeadline,
  type AlertsLandFilter,
} from "../lib/alertsWidgets";
import { paginate } from "../lib/pagination";
import { INTEGRATED_ALERTS_DATASET_ID } from "../lib/widgets";
import AlertsListFrame from "./AlertsListFrame";
import {
  BodyCell,
  HeaderCell,
  Kpi,
  type AlertsFailure,
} from "./alertsListParts";
import { ListPager, usePageFor } from "./ListPager";
import { CustomPeriodPill, pillProps } from "./PeriodPills";

export type { AlertsFailure } from "./alertsListParts";

const PAGE_SIZE = 10;

const PILLS = Object.keys(
  ALERTS_CHIP_KEYS
) as (keyof typeof ALERTS_CHIP_KEYS)[];

const CONFIDENCES = Object.keys(TIERS) as AlertsConfidence[];

const LAND_FILTER_VALUES = Object.keys(LAND_FILTER_KEYS) as AlertsLandFilter[];

const LOCATION_FORMAT_ORDER = Object.keys(
  LOCATION_FORMATS
) as AlertLocationsFormat[];

/**
 * The line under the toolbar: the period on show, the land filter and how
 * to read the table.
 */
function explainer(
  range: DateRange,
  land: AlertsLandFilter,
  locale: Locale
): Message {
  return range.start === range.end
    ? {
        key: "dashboards.alertsList.explainer.day",
        values: { date: formatAlertDate(range.start, locale), land },
      }
    : {
        key: "dashboards.alertsList.explainer.span",
        values: {
          start: formatAlertDate(range.start, locale),
          end: formatAlertDate(range.end, locale),
          land,
        },
      };
}

/**
 * What the pane has to show, settled once by the container: nothing yet,
 * a failure with no rows behind it, or rows for a period — possibly with a
 * failure above them (a wider window or a land filter that did not load).
 */
export type AlertsListView =
  | { kind: "loading" }
  | { kind: "error"; failure: AlertsFailure }
  | {
      kind: "ready";
      /** The period the rows cover. */
      range: DateRange;
      /** The last day a custom range may reach (the latest alert date); bounds the custom inputs. */
      anchor: string;
      failure?: AlertsFailure;
    };

/** The design's NEW pill: red on a pale red ground, with a dot. */
function NewBadge() {
  const { t } = useTranslation();
  return (
    <Flex
      as="span"
      display="inline-flex"
      align="center"
      gap="4px"
      px="6px"
      py="2px"
      rounded="full"
      bg="#FEF2F2"
      border="1px solid"
      borderColor="#F8BABA"
      color="#B91C1C"
      fontFamily="mono"
      fontSize="10px"
      fontWeight="medium"
      lineHeight="14px"
    >
      <Box as="span" boxSize="6px" rounded="full" bg="#B91C1C" aria-hidden />
      {t("dashboards.alertsList.newBadge")}
    </Flex>
  );
}

/** The headline over the list: the new week and the 30 days to the latest alert date. */
function Headline({ headline }: { headline: AlertsHeadline }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { newWeek, since } = headline;
  return (
    <Flex py="4px" align="stretch" wrap="wrap" rowGap="8px">
      <Kpi
        name={t("dashboards.alertsList.kpi.new")}
        value={formatHa(newWeek.ha, locale)}
        label={t("dashboards.alertsList.kpi.new.unit")}
        period={t("dashboards.alertsList.kpi.detected", {
          range: formatRangeCaps(newWeek.range, locale),
        })}
        tone="new"
        pr="24px"
      />
      <Box w="1px" bg="#DDE2F5" aria-hidden />
      <Kpi
        name={t("dashboards.alertsList.kpi.since")}
        value={formatHa(since.ha, locale)}
        label={t("dashboards.alertsList.kpi.since.unit", {
          date: formatSinceDay(since.range.start, locale),
        })}
        period={formatRangeCaps(since.range, locale)}
        tone="since"
        px="24px"
      />
    </Flex>
  );
}

/**
 * The white card of the alerts widget (Figma "Alert list widget", Stage 1
 * columns): the curated caption, the headline figures, the period pills with
 * the Custom popover, the Confidence and Intersects dropdowns, an explainer,
 * then the table of alert days with its footer and the map pane beside it
 * (under it when the card is single or the grid narrow), and the Download
 * menu (the daily totals, and the alert locations as CSV or shapefile).
 * Presentational: the rows arrive filtered to the period and confidence,
 * every choice goes back up through a callback, and nothing here fetches.
 * The container (`DashboardAlertsWidget`) owns the query and the date-range
 * state it shares with the map pane, and passes the pane in. The layout and
 * the loading, failure and empty states are `AlertsListFrame`'s, which the
 * fire alerts list shares.
 *
 * The custom dates are the one input this pane judges itself: a bound
 * outside the 30 days the widget covers is ignored (a date input reports
 * every keystroke, so a year passes through "0002"), and an end before the
 * start is refused with a line saying so; only a range that holds goes up.
 */
export default function DashboardAlertsList({
  view,
  isFetching,
  rows,
  headline,
  chip,
  confidence,
  landFilter,
  custom,
  mapPane,
  sideBySide,
  onChip,
  onConfidence,
  onLandFilter,
  onCustomChange,
  onDownloadCsv,
  onDownloadLocations,
  onRetry,
}: {
  view: AlertsListView;
  /** A refetch in flight behind rows already on show (a widened window, a land filter). */
  isFetching: boolean;
  /** The rows for the chosen period and confidence, newest first. */
  rows: readonly AlertDay[];
  /** The figures over the list, once a list has arrived. */
  headline?: AlertsHeadline;
  chip: AlertsChip;
  confidence: AlertsConfidence;
  landFilter: AlertsLandFilter;
  /** The committed custom range, once the Custom pill has been opened. */
  custom?: DateRange;
  /** The map pane, placed beside the table. */
  mapPane: React.ReactNode;
  /** Whether the map may sit beside the table (a full-width card); it still stacks in a narrow grid. */
  sideBySide: boolean;
  onChip: (chip: AlertsChip) => void;
  onConfidence: (confidence: AlertsConfidence) => void;
  onLandFilter: (filter: AlertsLandFilter) => void;
  onCustomChange: (range: DateRange) => void;
  /** Saves the rows on show (period, confidence and land filter applied) as CSV. */
  onDownloadCsv: () => void;
  /**
   * Prepares and saves the alert locations on show, in `format`; a toast
   * follows the file, not the menu. Given only for an area with alert
   * locations; without it the location items are disabled, with the reason.
   */
  onDownloadLocations?: (format: AlertLocationsFormat) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const ready = view.kind === "ready";
  const range = ready ? view.range : undefined;

  // The page resets whenever the rows it indexes change identity (a chip, a
  // tier, a land filter, a new period).
  const [page, setPage] = usePageFor(
    `${chip}|${confidence}|${landFilter}|${range?.start}|${range?.end}`
  );

  const paged = paginate(rows, page, PAGE_SIZE);
  const summary = rowsSummary(rows, confidence);
  const alertDays = t("dashboards.alertsList.days", { count: summary.days });

  return (
    <AlertsListFrame
      state={view}
      caption={
        <InsightCaption
          curated
          dataset={{
            id: INTEGRATED_ALERTS_DATASET_ID,
            name: DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name,
          }}
        />
      }
      headline={headline && <Headline headline={headline} />}
      toolbar={
        <>
          {PILLS.map((value) => {
            const selected = chip === value;
            return (
              <Button
                key={value}
                {...pillProps(selected)}
                aria-pressed={selected}
                disabled={!ready}
                onClick={() => onChip(value)}
              >
                {value === "new-week" && selected && (
                  <Box
                    as="span"
                    boxSize="6px"
                    rounded="full"
                    bg="white"
                    aria-hidden
                  />
                )}
                {t(ALERTS_CHIP_KEYS[value])}
              </Button>
            );
          })}
          <CustomPeriodPill
            selected={chip === "custom"}
            disabled={!ready}
            custom={ready ? custom : undefined}
            bounds={ready ? sinceRange(view.anchor) : undefined}
            onOpen={() => onChip("custom")}
            onChange={onCustomChange}
          />
          <Box w="1px" h="20px" bg="#DDE2F5" aria-hidden />
          <Pill
            variant="text"
            label={t("dashboards.alertsList.confidence")}
            value={confidence}
            options={CONFIDENCES.map((value) => ({
              value,
              label: t(TIERS[value].labelKey),
            }))}
            onSelect={onConfidence}
          />
          <Pill
            variant="text"
            label={t("dashboards.alertsList.intersects")}
            value={landFilter}
            options={LAND_FILTER_VALUES.map((value) => ({
              value,
              label: t(LAND_FILTER_KEYS[value]),
            }))}
            onSelect={onLandFilter}
          />
        </>
      }
      explainer={range && text(explainer(range, landFilter, locale))}
      isFetching={isFetching}
      isEmpty={rows.length === 0}
      emptyText={t("dashboards.alertsList.empty")}
      loadingLabel={t("dashboards.alertsList.loading")}
      table={
        <Table.Root
          size="sm"
          variant="line"
          bg="transparent"
          aria-label={t("dashboards.alertsList.table")}
        >
          <Table.Header>
            <Table.Row>
              <HeaderCell />
              <HeaderCell>{t("dashboards.alertsList.column.date")}</HeaderCell>
              <HeaderCell>{t("dashboards.alertsList.confidence")}</HeaderCell>
              <HeaderCell numeric>
                {t("dashboards.alertsList.column.area")}
              </HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {paged.items.map((row) => (
              <Table.Row key={row.date} bg="transparent">
                <BodyCell w="76px">{row.isNew && <NewBadge />}</BodyCell>
                <BodyCell>{formatAlertDate(row.date, locale)}</BodyCell>
                <BodyCell>{tierText(rowTierIds(row, confidence), t)}</BodyCell>
                <BodyCell numeric>
                  {formatHa(rowArea(row, confidence), locale)}
                </BodyCell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      }
      footer={{
        summary: (
          <>
            {paged.totalPages > 1
              ? t("dashboards.alertsList.showing", {
                  start: (paged.page - 1) * PAGE_SIZE + 1,
                  end: Math.min(paged.page * PAGE_SIZE, summary.days),
                  total: summary.days,
                })
              : alertDays}
            {" · "}
            {t("dashboards.alertsList.periodArea", {
              area: formatHa(summary.ha, locale),
            })}
          </>
        ),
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
      // Widget actions, as the chart card's row: the rows on show as CSV,
      // and the alerts behind them as points, each with what it holds
      // (design A1). The design's "View data source" waits on a source
      // link the catalogue does not carry yet.
      actions={
        <DownloadMenu
          onCsv={onDownloadCsv}
          csvLabel={t("dashboards.alertsList.download.csv")}
          csvDescription={t("dashboards.alertsList.download.csv.about", {
            days: alertDays,
          })}
          disabled={rows.length === 0}
          requestItems={LOCATION_FORMAT_ORDER.map((format) => ({
            value: `locations-${format}`,
            icon: <MapPinIcon size={14} />,
            label: t(LOCATION_FORMATS[format].labelKey),
            description: onDownloadLocations
              ? `${t(LOCATION_FORMATS[format].aboutKey)} ${t(
                  "dashboards.alertsList.download.estimate",
                  { points: estimateAlertPoints(summary.ha, locale) }
                )}`
              : t("dashboards.alertsList.download.unavailable"),
            disabled: !onDownloadLocations,
            onSelect: () => onDownloadLocations?.(format),
          }))}
        />
      }
      onRetry={onRetry}
    />
  );
}
