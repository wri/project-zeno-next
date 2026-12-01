import { useState } from "react";
import type { TFunction } from "i18next";
import { Box, Button, Flex, Skeleton, Table, Text } from "@chakra-ui/react";
import { MapPinIcon } from "@phosphor-icons/react";

import InsightCaption from "@/app/components/InsightCaption";
import DownloadMenu from "@/src/shared/ui/DownloadMenu";
import { DATASET_CARD_BY_ID } from "@/app/constants/datasets";
import {
  useTranslation,
  type Locale,
  type MessageKey,
} from "@/src/shared/lib/i18n";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { Pill } from "@/src/shared/ui/Pill";
import { isRetryable, type AlertsListError } from "../api/alerts";
import {
  estimateAlertPoints,
  formatAlertDate,
  formatHa,
  formatRangeCaps,
  formatSinceDay,
  LAND_FILTERS,
  LOCATION_FORMATS,
  rowArea,
  rowsSummary,
  rowTierIds,
  sinceRange,
  type AlertDay,
  type AlertLocationsFormat,
  type AlertsChip,
  type AlertsConfidence,
  type AlertsHeadline,
  type AlertsLandFilter,
} from "../lib/alertsWidgets";
import { localeOf } from "../lib/dates";
import { pageNumbers, paginate } from "../lib/pagination";
import { INTEGRATED_ALERTS_DATASET_ID } from "../lib/widgets";
import { TWO_COLUMN_QUERY } from "./gridLayout";
import { CustomPeriodPill, pillProps } from "./PeriodPills";

const PAGE_SIZE = 10;

const CHIP_LABELS: Record<Exclude<AlertsChip, "custom">, MessageKey> = {
  "new-week": "dashboards.alertsList.chip.newWeek",
  "last-30-days": "dashboards.alertsChart.last30Days",
};

/** Each confidence choice in words, in the toggle and the table. */
const TIER_LABELS: Record<AlertsConfidence, MessageKey> = {
  all: "dashboards.alertsList.tier.all",
  high: "dashboards.alertsList.tier.high",
  highest: "dashboards.alertsList.tier.highest",
};

/** The preset period pills, in the toolbar's order; Custom follows them. */
const PILLS: Exclude<AlertsChip, "custom">[] = ["new-week", "last-30-days"];

const CONFIDENCES: AlertsConfidence[] = ["all", "high", "highest"];

const LAND_FILTER_VALUES = Object.keys(LAND_FILTERS) as AlertsLandFilter[];

const LOCATION_FORMAT_ORDER = Object.keys(
  LOCATION_FORMATS
) as AlertLocationsFormat[];

/** A failed fetch, as the pane words it. */
export type AlertsFailure = Pick<AlertsListError, "kind" | "detail">;

/**
 * The sentence for a failure: the backend's own for a refused request or a
 * failed job (a 422 or 502 `detail`), a sign-in prompt, else the generic
 * line.
 */
function failureMessage(failure: AlertsFailure, t: TFunction): string {
  if (failure.detail) return failure.detail;
  return failure.kind === "unauthenticated"
    ? t("dashboards.alertsList.signIn")
    : t("dashboards.alertsList.loadFailed");
}

/**
 * The line under the toolbar: the period on show, the land filter and how
 * to read the table.
 */
function explainer(
  range: DateRange,
  land: AlertsLandFilter,
  locale: Locale,
  t: TFunction
): string {
  return range.start === range.end
    ? t("dashboards.alertsList.explainer.day", {
        date: formatAlertDate(range.start, locale),
        land,
      })
    : t("dashboards.alertsList.explainer.span", {
        start: formatAlertDate(range.start, locale),
        end: formatAlertDate(range.end, locale),
        land,
      });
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

/**
 * One figure of the headline (the design's "KPI"): the hectares large, what
 * they are beside them, and the period they cover in mono beneath. The
 * new-week figure is red with the NEW dot; the since figure is the title
 * blue.
 */
function Kpi({
  name,
  ha,
  label,
  period,
  tone,
  ...rest
}: {
  name: string;
  ha: number;
  label: string;
  period: string;
  tone: "new" | "since";
} & React.ComponentProps<typeof Flex>) {
  const { i18n } = useTranslation();
  return (
    <Flex role="group" aria-label={name} direction="column" gap="2px" {...rest}>
      <Flex align="center" gap="8px">
        {tone === "new" && (
          <Box
            as="span"
            boxSize="8px"
            rounded="full"
            bg="#EF4444"
            aria-hidden
          />
        )}
        <Text
          as="span"
          fontSize="28px"
          lineHeight="34px"
          fontWeight="normal"
          color={tone === "new" ? "#B91C1C" : "#172B7A"}
          css={{ fontVariantNumeric: "tabular-nums" }}
        >
          {formatHa(ha, localeOf(i18n))}
        </Text>
        <Text
          as="span"
          fontSize="14px"
          lineHeight="20px"
          fontWeight="medium"
          color="#131619"
        >
          {label}
        </Text>
      </Flex>
      <Text
        fontFamily="mono"
        fontSize="10px"
        lineHeight="14px"
        color="#565E7B"
        whiteSpace="nowrap"
      >
        {period}
      </Text>
    </Flex>
  );
}

/** The headline over the list: the new week and the 30 days to the latest alert date. */
function Headline({ headline }: { headline: AlertsHeadline }) {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n);
  const { newWeek, since } = headline;
  return (
    <Flex py="4px" align="stretch" wrap="wrap" rowGap="8px">
      <Kpi
        name={t("dashboards.alertsList.kpi.new")}
        ha={newWeek.ha}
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
        ha={since.ha}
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

/** A failure and, when a retry can help, the button for it. */
function FailureNotice({
  failure,
  onRetry,
}: {
  failure: AlertsFailure;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Flex
      role="alert"
      align="center"
      gap="8px"
      wrap="wrap"
      px="8px"
      py="6px"
      bg="#FEF2F2"
      borderWidth="1px"
      borderColor="#F8BABA"
      borderRadius="sm"
    >
      <Text flex="1" minW={0} fontSize="12px" color="fg">
        {failureMessage(failure, t)}
      </Text>
      {isRetryable(failure.kind) && (
        <Button size="xs" variant="outline" bg="white" onClick={onRetry}>
          {t("dashboards.alertsList.retry")}
        </Button>
      )}
    </Flex>
  );
}

function HeaderCell({
  children,
  numeric,
}: {
  children?: React.ReactNode;
  numeric?: boolean;
}) {
  return (
    <Table.ColumnHeader
      scope="col"
      px="8px"
      py="6px"
      fontFamily="mono"
      fontSize="10px"
      fontWeight="normal"
      lineHeight="14px"
      color="#565E7B"
      textTransform="uppercase"
      whiteSpace="nowrap"
      borderColor="#EEF0F7"
      textAlign={numeric ? "end" : undefined}
    >
      {children}
    </Table.ColumnHeader>
  );
}

function BodyCell({
  children,
  numeric,
  ...rest
}: {
  children?: React.ReactNode;
  numeric?: boolean;
} & React.ComponentProps<typeof Table.Cell>) {
  return (
    <Table.Cell
      px="8px"
      py="7px"
      fontSize="12px"
      borderColor="#EEF0F7"
      whiteSpace={numeric ? undefined : "nowrap"}
      textAlign={numeric ? "end" : undefined}
      css={numeric ? { fontVariantNumeric: "tabular-nums" } : undefined}
      {...rest}
    >
      {children}
    </Table.Cell>
  );
}

/** The pager's ‹ › arrows: plain text buttons in the footer's grey. */
const pagerArrowProps = {
  size: "xs",
  variant: "plain",
  px: 0,
  minW: "auto",
  h: "18px",
  fontSize: "13px",
  color: "#565E7B",
} as const;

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
 * state it shares with the map pane, and passes the pane in.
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
   * locations (a GADM country, state or district); without it the location
   * items are disabled, with the reason.
   */
  onDownloadLocations?: (format: AlertLocationsFormat) => void;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n);
  const ready = view.kind === "ready";
  const range = ready ? view.range : undefined;

  // The page resets whenever the rows it indexes change identity (a chip, a
  // tier, a new period). Reconciled during render, not in an effect, so the
  // table never paints a stale page first.
  const pageKey = `${chip}|${confidence}|${landFilter}|${range?.start}|${range?.end}`;
  const [paging, setPaging] = useState({ key: pageKey, page: 1 });
  const page = paging.key === pageKey ? paging.page : 1;
  const setPage = (next: number) => setPaging({ key: pageKey, page: next });

  const paged = paginate(rows, page, PAGE_SIZE);
  const summary = rowsSummary(rows, confidence);
  const alertDays = t("dashboards.alertsList.days", { count: summary.days });

  return (
    <Flex
      direction="column"
      gap="12px"
      p="12px"
      bg="white"
      borderWidth="1px"
      borderColor="#DDE2F5"
      borderRadius="sm"
      minW={0}
    >
      <InsightCaption
        curated
        datasetName={
          DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name
        }
      />

      {headline ? (
        <Headline headline={headline} />
      ) : (
        view.kind === "loading" && (
          <Flex py="4px" gap="24px" aria-hidden>
            <Skeleton h="50px" w="180px" />
            <Skeleton h="50px" w="260px" />
          </Flex>
        )
      )}

      {/* Filter toolbar: the period pills, a divider, the two dropdowns */}
      <Flex gap="6px" align="center" wrap="wrap">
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
              {t(CHIP_LABELS[value])}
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
            label: t(TIER_LABELS[value]),
          }))}
          onSelect={onConfidence}
        />
        <Pill
          variant="text"
          label={t("dashboards.alertsList.intersects")}
          value={landFilter}
          options={LAND_FILTER_VALUES.map((value) => ({
            value,
            label: t(LAND_FILTERS[value].label),
          }))}
          onSelect={onLandFilter}
        />
      </Flex>

      {range && (
        <Text fontSize="12px" lineHeight="16px" color="#565E7B">
          {explainer(range, landFilter, locale, t)}
        </Text>
      )}

      {view.kind === "ready" && view.failure && (
        <FailureNotice failure={view.failure} onRetry={onRetry} />
      )}

      {/* The table and the map: side by side across a full-width card in a
          two-column grid, stacked otherwise. The map column takes the
          table's height beside it and a height of its own beneath it. */}
      <Flex
        direction="column"
        gap="16px"
        align="stretch"
        css={
          sideBySide
            ? { [TWO_COLUMN_QUERY]: { flexDirection: "row" } }
            : undefined
        }
      >
        <Flex direction="column" gap="12px" flex="1 1 0" minW={0}>
          {view.kind === "loading" ? (
            <Flex
              direction="column"
              gap="8px"
              aria-label={t("dashboards.alertsList.loading")}
            >
              <Skeleton h="14px" w="60%" />
              <Skeleton h="14px" w="90%" />
              <Skeleton h="14px" w="80%" />
            </Flex>
          ) : view.kind === "error" ? (
            <FailureNotice failure={view.failure} onRetry={onRetry} />
          ) : rows.length === 0 ? (
            <Text fontSize="14px" color="fg.muted" py="8px">
              {t("dashboards.alertsList.empty")}
            </Text>
          ) : (
            <Box
              overflowX="auto"
              opacity={isFetching ? 0.6 : 1}
              aria-busy={isFetching}
              transition="opacity 0.15s ease"
            >
              <Table.Root
                size="sm"
                variant="line"
                bg="transparent"
                aria-label={t("dashboards.alertsList.table")}
              >
                <Table.Header>
                  <Table.Row>
                    <HeaderCell />
                    <HeaderCell>
                      {t("dashboards.alertsList.column.date")}
                    </HeaderCell>
                    <HeaderCell>
                      {t("dashboards.alertsList.confidence")}
                    </HeaderCell>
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
                      <BodyCell>
                        {rowTierIds(row, confidence)
                          .map((tier) => t(TIER_LABELS[tier]))
                          .join(" · ")}
                      </BodyCell>
                      <BodyCell numeric>
                        {formatHa(rowArea(row, confidence), locale)}
                      </BodyCell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Box>
          )}

          {ready && (
            <Flex align="center" justify="space-between" gap="8px" wrap="wrap">
              <Text fontSize="12px" lineHeight="16px" color="#565E7B">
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
              </Text>
              {paged.totalPages > 1 && (
                <Flex
                  align="center"
                  gap="10px"
                  aria-label={t("dashboards.alertsList.pages")}
                >
                  <Button
                    {...pagerArrowProps}
                    aria-label={t("dashboards.list.pagination.previous")}
                    disabled={paged.page === 1}
                    onClick={() => setPage(paged.page - 1)}
                  >
                    ‹
                  </Button>
                  {pageNumbers(paged.page, paged.totalPages).map(
                    (entry, index) =>
                      entry === "…" ? (
                        <Text
                          key={`gap-${index}`}
                          as="span"
                          fontSize="12px"
                          color="#565E7B"
                          aria-hidden
                        >
                          …
                        </Text>
                      ) : (
                        <Button
                          key={entry}
                          size="xs"
                          variant="plain"
                          px={0}
                          minW="auto"
                          h="17px"
                          fontSize="12px"
                          fontWeight={
                            entry === paged.page ? "medium" : "normal"
                          }
                          color={entry === paged.page ? "#0049AA" : "#565E7B"}
                          aria-label={t("dashboards.list.pagination.page", {
                            page: entry,
                          })}
                          aria-current={
                            entry === paged.page ? "page" : undefined
                          }
                          onClick={() => setPage(entry)}
                        >
                          {entry}
                        </Button>
                      )
                  )}
                  <Button
                    {...pagerArrowProps}
                    aria-label={t("dashboards.list.pagination.next")}
                    disabled={paged.page === paged.totalPages}
                    onClick={() => setPage(paged.page + 1)}
                  >
                    ›
                  </Button>
                </Flex>
              )}
            </Flex>
          )}
        </Flex>

        <Box
          flex="1 1 0"
          minW={0}
          h={{ base: "280px", md: "360px" }}
          css={
            sideBySide ? { [TWO_COLUMN_QUERY]: { height: "auto" } } : undefined
          }
        >
          {mapPane}
        </Box>
      </Flex>

      {/* Widget actions, as the chart card's row: the rows on show as CSV,
          and the alerts behind them as points, each with what it holds
          (design A1). The design's "View data source" waits on a source
          link the catalogue does not carry yet. */}
      {ready && (
        <Flex gap="8px" align="center">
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
              label: t(LOCATION_FORMATS[format].label),
              description: onDownloadLocations
                ? `${t(LOCATION_FORMATS[format].about)} ${t(
                    "dashboards.alertsList.download.estimate",
                    { points: estimateAlertPoints(summary.ha, locale) }
                  )}`
                : t("dashboards.alertsList.download.unavailable"),
              disabled: !onDownloadLocations,
              onSelect: () => onDownloadLocations?.(format),
            }))}
          />
        </Flex>
      )}
    </Flex>
  );
}
