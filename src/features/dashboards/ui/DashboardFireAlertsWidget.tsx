import { useMemo, useState } from "react";
import { Box } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";

import {
  alertsParamChips,
  type ParamChipData,
} from "@/app/components/widgets/analysis-params-utils";
import {
  useLocale,
  useMessageText,
  useTranslation,
} from "@/src/shared/lib/i18n";
import { downloadCsv } from "@/src/shared/lib/csv";
import type { DateRange } from "@/src/shared/lib/iso-date";
import type { AlertsListError } from "../api/alerts";
import { fetchFireAlertsList } from "../api/fire-alerts";
import { dashboardKeys } from "../api/query-keys";
import { formatFreshness } from "../lib/alerts-summary";
import {
  alertsCsvFilename,
  rowsInRange,
  widenedWindow,
} from "../lib/alertsWidgets";
import {
  FIRE_TIERS,
  fireAlertsPeriod,
  fireAlertsCsv,
  fireAlertsHeadline,
  fireAlertsMapLayer,
  fireAlertsWidgetSpec,
  fireChipRange,
  type FireAlertsConfidence,
  type FireAlertsList,
  type FireAlertsWidgetSpec,
} from "../lib/fireAlertsWidgets";
import { AlertsDataDates } from "./AlertsDataDates";
import DashboardAlertsMapPane from "./DashboardAlertsMapPane";
import type { AlertsListView } from "./AlertsListFrame";
import DashboardFireAlertsList from "./DashboardFireAlertsList";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardWidgetDocument from "./DashboardWidgetDocument";
import type { AlertListWidgetProps } from "./alertListWidgetProps";
import { ALERTS_LIST_QUERY, useAlertsPeriod } from "./useAlertsPeriod";

/** The fire data's tooltip: new data arrives every day. */
const FIRE_DATA_TOOLTIP = {
  labelKey: "dashboards.fireAlerts.dataTooltip.label",
  bodyKey: "dashboards.fireAlerts.dataTooltip",
} as const;

/**
 * The `widget_type: "fire_alerts"` card (PZB-1756): the live VIIRS fire
 * alerts list beside the fire alerts map, in the one shell every widget
 * draws. The two panes share one date
 * range, so both always show the same period, and one confidence choice:
 * under High the map draws only the high confidence detections.
 *
 * One fetch per view: the widget asks for the backend's default period, the
 * 30 days to the last complete day, and the New detections and Last 30 days
 * chips filter the cached rows. A custom range reaching outside the rows
 * fetched asks again for a window covering it, once the typing has paused;
 * the rows on show stay while it loads. Chips, confidence and the custom
 * range are view state, never persisted.
 *
 * The Download menu saves the daily totals on show; there are no alert
 * locations to offer, as no VIIRS points endpoint exists.
 *
 * The export (`print`) has no static version of the list and map: it prints
 * the title and a pointer to the dashboard, and fetches nothing.
 */
export default function DashboardFireAlertsWidget({
  widget,
  print = false,
  ...card
}: AlertListWidgetProps) {
  const { t } = useTranslation();
  const spec = useMemo(
    () => fireAlertsWidgetSpec(widget.config, card.areaAoi?.name),
    [widget.config, card.areaAoi?.name]
  );
  const title = spec
    ? (spec.titleOverride ??
      t("dashboards.fireAlertsWidget.defaultTitle", { area: spec.aoi.name }))
    : t("dashboards.fireAlertsWidget.title");

  if (print) {
    return (
      <DashboardWidgetDocument
        title={title}
        placeholder={t("dashboards.fireAlertsWidget.printPlaceholder")}
        isDouble={card.isDouble}
      />
    );
  }

  if (!spec) {
    const { areaAoi, ...shell } = card;
    return (
      <DashboardWidgetCard
        title={title}
        placeholder={t("dashboards.fireAlertsWidget.placeholder")}
        removeMode="widget"
        {...shell}
        onRename={undefined}
      />
    );
  }

  return <FireAlertsCard spec={spec} title={title} {...card} />;
}

function FireAlertsCard({
  spec,
  title,
  ...card
}: { spec: FireAlertsWidgetSpec; title: string } & Omit<
  AlertListWidgetProps,
  "widget" | "print"
>) {
  const { areaAoi, ...shell } = card;
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const [confidence, setConfidence] = useState<FireAlertsConfidence>("all");
  // The window asked of the backend: none at first (its default), then only
  // ever wider, to cover a settled custom range.
  const [requestWindow, setRequestWindow] = useState<DateRange>();

  const { aoi, dataset } = spec;
  const query = useQuery<FireAlertsList, AlertsListError>({
    queryKey: dashboardKeys.fireAlerts(aoi, requestWindow),
    queryFn: () => fetchFireAlertsList(aoi, requestWindow),
    ...ALERTS_LIST_QUERY,
  });
  // The rows stay on show while a wider window loads and when that load fails.
  const {
    list,
    failure,
    chip,
    custom,
    settledCustom,
    range,
    settledRange,
    selectChip,
    changeCustom,
  } = useAlertsPeriod(query, "new-day", fireChipRange);

  // Only the alerts date: the fire data has no release date to show.
  const dataDatesMessage = formatFreshness(
    { latestAlertDate: list?.latestAlertDate },
    locale,
    "day-first"
  );
  const dataDates = dataDatesMessage && text(dataDatesMessage).toUpperCase();

  const rows = list && range ? rowsInRange(list.rows, range) : [];
  const view: AlertsListView =
    list && range
      ? {
          kind: "ready",
          range,
          bounds: fireAlertsPeriod(list.latestAlertDate),
          failure,
        }
      : failure
        ? { kind: "error", failure }
        : { kind: "loading" };

  // A settled custom range reaching outside the rows fetched is asked for,
  // in a window covering both; the rows already held stay on show meanwhile.
  // Only while Custom is chosen: a range left behind for a preset fetches
  // nothing. Reconciled during render against the window asked for, not the
  // one the backend answered with, so a start the backend raises to the
  // data's first day cannot ask again.
  if (list && chip === "custom" && settledCustom) {
    const fetched = requestWindow ?? list.window;
    const wider = widenedWindow(
      fireChipRange("custom", list, settledCustom),
      fetched
    );
    if (wider !== fetched) setRequestWindow(wider);
  }

  const paramChips = useMemo<ParamChipData[]>(
    () =>
      alertsParamChips(
        aoi.name,
        dataset.name,
        t(FIRE_TIERS[confidence].labelKey)
      ),
    [aoi.name, dataset.name, confidence, t]
  );

  // The rows as the table shows them: every day of the chip's period, in the
  // columns of the confidence choice.
  const saveCsv = () => {
    if (!range) return;
    downloadCsv(
      fireAlertsCsv(rows, confidence),
      alertsCsvFilename(aoi.name, range, "fire-alerts")
    );
  };

  return (
    <DashboardWidgetCard
      title={title}
      paramChips={paramChips}
      paramsAside={
        dataDates ? (
          <AlertsDataDates label={dataDates} tooltip={FIRE_DATA_TOOLTIP} />
        ) : undefined
      }
      removeMode="widget"
      {...shell}
      body={
        <Box px="8px" pb="8px">
          <DashboardFireAlertsList
            view={view}
            isFetching={query.isFetching && !!list}
            rows={rows}
            headline={list ? fireAlertsHeadline(list, confidence) : undefined}
            dataset={dataset}
            chip={chip}
            confidence={confidence}
            custom={custom}
            sideBySide={shell.isDouble}
            mapPane={
              <DashboardAlertsMapPane
                title={title}
                layer={fireAlertsMapLayer(spec, confidence, settledRange)}
                aoi={areaAoi}
              />
            }
            onChip={selectChip}
            onConfidence={setConfidence}
            onCustomChange={changeCustom}
            onDownloadCsv={saveCsv}
            onRetry={() => query.refetch()}
          />
        </Box>
      }
    />
  );
}
