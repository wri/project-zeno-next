import { Box, Flex, Skeleton, Text } from "@chakra-ui/react";

import {
  useLocale,
  useMessageText,
  useTranslation,
} from "@/src/shared/lib/i18n";

import {
  awaitingPeriodData,
  countWithNewAlerts,
  formatFreshness,
  formatPeriodRange,
  formatSourceFreshness,
  type AlertsFreshness,
  type AlertsSummary,
} from "../lib/alerts-summary";
import { AlertsDataDates } from "./AlertsDataDates";

/** The row's height, held whenever the row is silent so the cards never jump. */
const LINE_HEIGHT = "18px";

/**
 * The line under the "My dashboards" heading per the Figma cards list: how
 * many dashboards have new alerts detected over which days and, right-aligned,
 * how current the integrated alerts data is. With fires the line says "this
 * week" and each source's exact days are in the info tooltip, since their
 * weeks differ. Shimmers while either loads, so
 * the row never looks absent. Silent when the backend could assess no
 * dashboard. When the period starts after the latest detection (the data has
 * stalled, or the backend fell back to a calendar week) it says none were
 * detected yet, since a count of zero would then be a false reassurance.
 */
export default function DashboardsAlertsOverview({
  summary,
  dashboardIds,
  freshness,
  loading,
  withFires = false,
  firesFreshness,
}: {
  summary: AlertsSummary | undefined;
  dashboardIds: string[];
  /**
   * From the analytics API rather than the summary. Undefined when it failed:
   * the count then shows as is and the right-hand line is left out.
   */
  freshness: AlertsFreshness | undefined;
  /**
   * The list, the summary or the dates are still on their way. The left-hand
   * text waits for all, so "0 of n" never flashes before "No alerts detected".
   */
  loading: boolean;
  /** `?ff=viirs`: the dates are then listed per source. */
  withFires?: boolean;
  firesFreshness?: AlertsFreshness;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  if (loading) {
    // Widths roughly those of the text each bar stands in for.
    return (
      <Flex
        mt="8px"
        minH={LINE_HEIGHT}
        justify="space-between"
        align="center"
        gap={4}
        wrap="wrap"
      >
        <Skeleton h="14px" w="380px" maxW="100%" />
        <Skeleton h="12px" w="320px" maxW="100%" />
      </Flex>
    );
  }

  if (!summary || summary.assessedCount === 0) {
    return <Box mt="8px" minH={LINE_HEIGHT} />;
  }

  const total = dashboardIds.length;
  const period = formatPeriodRange(summary.startDate, summary.endDate, locale);
  const count = countWithNewAlerts(summary, dashboardIds);
  const noneYet =
    !!freshness &&
    count === 0 &&
    awaitingPeriodData(summary.startDate, freshness);
  let line: string;
  if (withFires) {
    line = noneYet
      ? t("dashboards.list.alerts.noneYetWeek")
      : t("dashboards.list.alerts.countWeek", { count, total });
  } else {
    line = noneYet
      ? t("dashboards.list.alerts.noneYet", { period })
      : t("dashboards.list.alerts.count", { count, total, period });
  }
  const countedPeriods = withFires
    ? [
        !summary.firesOnly &&
          t("dashboards.list.alerts.countedIntegrated", { period }),
        summary.firesPeriod &&
          t("dashboards.list.alerts.countedFires", {
            period: formatPeriodRange(
              summary.firesPeriod.startDate,
              summary.firesPeriod.endDate,
              locale
            ),
          }),
      ].filter((counted): counted is string => !!counted)
    : undefined;
  let freshnessLabel: string | undefined;
  if (withFires) {
    // The year once, at the end, unless the two sources' dates differ in it.
    const sameYearAsFires =
      firesFreshness?.latestAlertDate.slice(0, 4) ===
      freshness?.latestAlertDate.slice(0, 4);
    freshnessLabel = [
      freshness &&
        text(
          formatSourceFreshness(
            "integrated",
            freshness,
            locale,
            !sameYearAsFires
          )
        ),
      firesFreshness &&
        text(formatSourceFreshness("fires", firesFreshness, locale, true)),
    ]
      .filter(Boolean)
      .join(" · ");
  } else {
    const message = freshness && formatFreshness(freshness, locale);
    freshnessLabel = message && text(message);
  }

  return (
    <Flex
      mt="8px"
      minH={LINE_HEIGHT}
      justify="space-between"
      align="flex-end"
      gap={4}
      wrap="wrap"
    >
      <Text fontSize="14px" lineHeight={LINE_HEIGHT} color="#656E7B">
        {line}
      </Text>
      {freshnessLabel && (
        <AlertsDataDates
          size="md"
          label={freshnessLabel}
          periods={countedPeriods}
        />
      )}
    </Flex>
  );
}
