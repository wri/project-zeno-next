import {
  Box,
  Button,
  Flex,
  IconButton,
  Text,
  type ButtonProps,
} from "@chakra-ui/react";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import {
  useFeatureFlag,
  VIIRS_FEATURE_FLAG,
} from "@/src/shared/lib/feature-flags";
import {
  useLocale,
  useMessageText,
  useTranslation,
} from "@/src/shared/lib/i18n";

import { fetchFireAlertsList } from "../api/fire-alerts";
import { dashboardKeys } from "../api/query-keys";
import type { Dashboard } from "../api/schemas";
import { useDashboardAlertsSummary } from "../hooks/useDashboardAlertsSummary";
import { useDismissedAlertsWeek } from "../hooks/useDismissedAlertsWeek";
import { useFiresFreshness } from "../hooks/useFiresFreshness";
import { useIntegratedAlertsFreshness } from "../hooks/useIntegratedAlertsFreshness";
import {
  alertsStripAction,
  formatAlertArea,
  formatDataUpdated,
  formatPeriodRange,
  type AlertsStripAction,
  type AlertsSummary,
} from "../lib/alerts-summary";
import {
  FIRES_NRT_MONITORING,
  NRT_MONITORING,
} from "../lib/analysis-templates";
import { hasFireAlertsData, newWeekFires } from "../lib/fireAlertsWidgets";
import { firstAlertsWidgetId, firstFiresWidgetId } from "../lib/widgets";
import { scrollToWidgetWhenRendered } from "./scrollToSection";
import {
  useApplyAnalysisTemplate,
  useTemplateOffer,
} from "./useApplyAnalysisTemplate";
import { ALERTS_LIST_QUERY } from "./useAlertsPeriod";

const ACTION_BUTTON_PROPS = {
  size: "xs",
  variant: "outline",
  bg: "white",
  color: "#B91C1C",
  borderColor: "#F8BABA",
  flexShrink: 0,
  _hover: { bg: "#FEE2E2" },
} as const;

/** With fires, each line's action follows its text, as a link or a plain button. */
const LINK_BUTTON_PROPS = {
  size: "sm",
  variant: "plain",
  color: "primary.solid",
  textDecoration: "underline",
  h: "auto",
  px: 0,
} as const;

const ADD_FIRES_BUTTON_PROPS = {
  size: "sm",
  h: "32px",
  px: "8px",
  gap: "4px",
  variant: "outline",
  bg: "white",
  flexShrink: 0,
} as const;

/** The new fires the strip announces, from `newWeekFires`. */
type NewFires = ReturnType<typeof newWeekFires>;

/**
 * The Figma "Weekly alerts strip" (Playground 4549:3571): a red notice under
 * the dashboard title when the area had integrated alerts in the summary's
 * period: "142 ha of new integrated alerts, Nov 7–13 · High and Highest
 * confidence alerts · Data updated Nov 15". The area counts high and highest
 * confidence alerts only, like the alerts list. The period is counted back from the
 * newest alert; the data updated date says when GNW last got new alerts data,
 * which is about weekly. Dismissing hides the strip for that period; it
 * returns with the next one.
 *
 * With `?ff=viirs` (Figma Phase 3 2297:6098, 2297:6058) it gets a second line for the week's new
 * fire detections, and either line is enough to show it. Fires are asked for
 * only on a dashboard that has them or has Integrated news. One dismiss
 * covers both, for the same period: the fire data moves daily.
 */
export default function WeeklyAlertsStrip({
  dashboard,
  isOwner,
}: {
  dashboard: Dashboard;
  isOwner: boolean;
}) {
  const withFires = useFeatureFlag(VIIRS_FEATURE_FLAG);
  const { data: summary } = useDashboardAlertsSummary([dashboard.id]);
  const [dismissedWeek, dismiss] = useDismissedAlertsWeek(dashboard.id);

  const areaHa: number | undefined = summary?.newAlertAreaHa[dashboard.id];
  const dismissed = dismissedWeek === summary?.endDate;
  const firesWidgetId = firstFiresWidgetId(dashboard);
  const area = dashboard.aois[0];
  // Empty for a dashboard without an area: no subtype, so nothing is asked.
  const aoi = {
    source: area?.source ?? "",
    srcId: area?.src_id ?? "",
    subtype: area?.subtype ?? "",
    name: area?.name ?? "",
  };
  const wantsFires =
    withFires &&
    !!summary &&
    !dismissed &&
    hasFireAlertsData(aoi) &&
    (areaHa !== undefined || !!firesWidgetId);
  // The fire alerts widget's first request, so the two share one answer.
  const { data: fireList } = useQuery({
    queryKey: dashboardKeys.fireAlerts(aoi, undefined),
    queryFn: () => fetchFireAlertsList(aoi, undefined),
    enabled: wantsFires,
    ...ALERTS_LIST_QUERY,
  });
  const week = wantsFires && fireList ? newWeekFires(fireList) : undefined;
  const fires = week && week.count > 0 ? week : undefined;

  if (!summary || dismissed || (areaHa === undefined && !fires)) return null;

  return (
    <AlertsNotice
      dashboard={dashboard}
      isOwner={isOwner}
      summary={summary}
      areaHa={areaHa}
      withFires={withFires}
      fires={fires}
      firesWidgetId={firesWidgetId}
      onDismiss={() => dismiss(summary.endDate)}
    />
  );
}

/**
 * The strip itself, mounted only once there is something to announce, so a
 * dashboard without alerts costs no freshness or template registry request.
 *
 * Each line ends on its list: a View button that scrolls to the first one on
 * screen, or, for an owner whose dashboard has none, an Add button that
 * applies the source's monitoring template: a section with the chart, the
 * list and imagery (`useApplyAnalysisTemplate` shows its toasts and scrolls
 * to the new section). Once the template's widgets reach the cache the same
 * render offers View instead.
 */
function AlertsNotice({
  dashboard,
  isOwner,
  summary,
  areaHa,
  withFires,
  fires,
  firesWidgetId,
  onDismiss,
}: {
  dashboard: Dashboard;
  isOwner: boolean;
  summary: AlertsSummary;
  areaHa: number | undefined;
  withFires: boolean;
  fires: NewFires | undefined;
  firesWidgetId: string | undefined;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const hasIntegrated = areaHa !== undefined;
  const { data: freshness } = useIntegratedAlertsFreshness();
  const { data: firesFreshness } = useFiresFreshness(!!fires);
  const alertsWidgetId = firstAlertsWidgetId(dashboard);
  const offer = useTemplateOffer(
    dashboard,
    NRT_MONITORING,
    isOwner && hasIntegrated && !alertsWidgetId
  );
  const firesOffer = useTemplateOffer(
    dashboard,
    FIRES_NRT_MONITORING,
    isOwner && !!fires && !firesWidgetId
  );
  const apply = useApplyAnalysisTemplate(dashboard.id);

  const updated = (updatedOn: string | undefined, periodEnd: string) =>
    updatedOn
      ? ` · ${text(formatDataUpdated(updatedOn, locale, periodEnd))}`
      : "";

  const actionButton = (
    action: AlertsStripAction,
    {
      template,
      viewLabel,
      addLabel,
      viewProps,
      addProps,
    }: {
      template: string;
      viewLabel: string;
      addLabel: React.ReactNode;
      viewProps: ButtonProps;
      addProps: ButtonProps;
    }
  ) => {
    if (action.kind === "view") {
      return (
        <Button
          {...viewProps}
          onClick={() => scrollToWidgetWhenRendered(action.widgetId)}
        >
          {viewLabel}
        </Button>
      );
    }
    if (action.kind === "add") {
      return (
        <Button
          {...addProps}
          disabled={action.state !== "idle"}
          onClick={() => apply.mutate(template)}
        >
          {action.state === "building"
            ? t("dashboards.alertsStrip.adding")
            : addLabel}
        </Button>
      );
    }
    return null;
  };

  const integratedAction =
    hasIntegrated &&
    actionButton(alertsStripAction({ alertsWidgetId, offer }), {
      template: NRT_MONITORING,
      viewLabel: withFires
        ? t("dashboards.alertsStrip.viewIntegrated")
        : t("dashboards.alertsStrip.view"),
      addLabel: t("dashboards.alertsStrip.add"),
      viewProps: withFires ? LINK_BUTTON_PROPS : ACTION_BUTTON_PROPS,
      addProps: ACTION_BUTTON_PROPS,
    });

  return (
    <Flex
      role="status"
      align="center"
      gap="12px"
      px="16px"
      py="8px"
      bg="#FEF2F2"
      borderWidth="1px"
      borderColor="#F8BABA"
      rounded="8px"
    >
      <Flex flex="1" minW={0} direction="column" gap="4px">
        {areaHa !== undefined && (
          <AlertLine
            headline={t("dashboards.alertsStrip.headline", {
              area: formatAlertArea(areaHa, locale),
              period: formatPeriodRange(
                summary.startDate,
                summary.endDate,
                locale
              ),
            })}
            detail={`· ${t(
              withFires
                ? "dashboards.alertsStrip.integratedConfidence"
                : "dashboards.alertsStrip.confidence"
            )}${updated(freshness?.updatedOn, summary.endDate)}`}
            withFires={withFires}
          >
            {withFires && integratedAction}
          </AlertLine>
        )}
        {fires && (
          <AlertLine
            headline={t("dashboards.alertsStrip.fires.headline", {
              count: fires.count,
              period: formatPeriodRange(fires.startDate, fires.endDate, locale),
            })}
            detail={`· ${t("dashboards.alertsStrip.fires.confidence")}${updated(firesFreshness?.updatedOn, fires.endDate)}`}
            withFires={withFires}
          >
            {actionButton(
              alertsStripAction({
                alertsWidgetId: firesWidgetId,
                offer: firesOffer,
              }),
              {
                template: FIRES_NRT_MONITORING,
                viewLabel: t("dashboards.alertsStrip.fires.view"),
                addLabel: (
                  <>
                    <PlusIcon />
                    {t("dashboards.alertsStrip.fires.add")}
                  </>
                ),
                viewProps: LINK_BUTTON_PROPS,
                addProps: ADD_FIRES_BUTTON_PROPS,
              }
            )}
          </AlertLine>
        )}
      </Flex>
      {!withFires && integratedAction}
      <IconButton
        aria-label={t("dashboards.alertsStrip.dismiss")}
        size="xs"
        variant="ghost"
        color={withFires ? "neutral.700" : "#B91C1C"}
        // With two lines it sits beside the first one.
        alignSelf={withFires ? "flex-start" : undefined}
        mt={withFires ? "-3px" : undefined}
        minW="28px"
        h="28px"
        _hover={{ bg: "#FEE2E2" }}
        onClick={onDismiss}
      >
        <XIcon size={16} />
      </IconButton>
    </Flex>
  );
}

/** One source's line: the red dot, what is new, how it was counted. */
function AlertLine({
  headline,
  detail,
  withFires,
  children,
}: {
  headline: string;
  detail: string;
  /** The `?ff=viirs` design: darker dot, larger detail right after its headline. */
  withFires: boolean;
  children?: React.ReactNode;
}) {
  const dot = (
    <Box
      as="span"
      aria-hidden
      display="block"
      flexShrink={0}
      boxSize="8px"
      rounded="full"
      bg={withFires ? "#B91C1C" : "#EF4444"}
      // With fires it hangs beside the headline's first row, so it stays
      // there when the line wraps.
      {...(withFires && {
        position: "absolute",
        left: "-20px",
        top: "0.4em",
      })}
    />
  );
  return (
    <Flex align="center" gap="12px" pl={withFires ? "20px" : undefined}>
      {!withFires && dot}
      <Flex flex="1" minW={0} align="center" gap="12px" wrap="wrap">
        {/* Without the flag the two sit in the row like the action does. */}
        <Flex
          display={withFires ? "flex" : "contents"}
          align="center"
          columnGap="4px"
          wrap="wrap"
        >
          <Text
            position="relative"
            fontSize="14px"
            fontWeight="medium"
            color="#B91C1C"
          >
            {withFires && dot}
            {headline}
          </Text>
          <Text fontSize={withFires ? "14px" : "13px"} color="#565E7B">
            {detail}
          </Text>
        </Flex>
        {children}
      </Flex>
    </Flex>
  );
}
