import { useMemo, useState } from "react";
import { Box } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";

import {
  useLocale,
  useMessageText,
  useTranslation,
} from "@/src/shared/lib/i18n";

import {
  alertsParamChips,
  type ParamChipData,
} from "@/app/components/widgets/analysis-params-utils";
import { DATASET_CARD_BY_ID } from "@/app/constants/datasets";
import { downloadCsv } from "@/src/shared/lib/csv";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { fetchAlertsList, type AlertsListError } from "../api/alerts";
import { dashboardKeys } from "../api/query-keys";
import { useIntegratedAlertsFreshness } from "../hooks/useIntegratedAlertsFreshness";
import { formatFreshness } from "../lib/alerts-summary";
import { INTEGRATED_ALERTS_DATASET_ID } from "../lib/widgets";
import {
  alertsCsv,
  alertsCsvFilename,
  alertsHeadline,
  alertsMapLayer,
  alertsWidgetSpec,
  chipRange,
  TIERS,
  tierText,
  rowsInRange,
  sinceRange,
  visibleRows,
  widenedWindow,
  type AlertLocationsFormat,
  type AlertsConfidence,
  type AlertsLandFilter,
  type AlertsList,
  type AlertsWidgetSpec,
} from "../lib/alertsWidgets";
import { AlertsDataDates } from "./AlertsDataDates";
import type { AlertsListView } from "./AlertsListFrame";
import DashboardAlertsList from "./DashboardAlertsList";
import DashboardAlertsMapPane from "./DashboardAlertsMapPane";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardWidgetDocument from "./DashboardWidgetDocument";
import { useAlertLocationsDownload } from "./useAlertLocationsDownload";
import type { AlertListWidgetProps } from "./alertListWidgetProps";
import { ALERTS_LIST_QUERY, useAlertsPeriod } from "./useAlertsPeriod";

/** The dataset the list's caption names. */
const ALERTS_DATASET = {
  id: INTEGRATED_ALERTS_DATASET_ID,
  name: DATASET_CARD_BY_ID[INTEGRATED_ALERTS_DATASET_ID].dataset_name,
};

/**
 * The `widget_type: "alerts"` card (PZB-1468, Stage 1): the live alerts list
 * beside the alerts map, in the one shell every widget draws. The two panes
 * share one date range — a chip or custom range in the list re-dates the
 * map's tiles — so both always show the same period.
 *
 * One fetch per view: the widget asks for the backend's default window, the
 * 30 days to the latest alert date, and the chips filter the cached rows.
 * The widget looks 30 days back from that date (the Last 30 days pill, the
 * headline's "since" period, the furthest a custom range reaches), so when
 * the window falls short of it (the backend could not read the date and
 * counted from today) it asks once more for a window reaching that far; an
 * Intersects land filter asks again too, and then the rows on show stay
 * while the new list loads. Chips, confidence, land filter and the params
 * toggle are view state, never persisted.
 *
 * The Download menu saves the daily totals on show, or asks the analytics
 * API for the alert locations behind them (`useAlertLocationsDownload`),
 * for a GADM area only.
 *
 * The config is parsed once (`alertsWidgetSpec`); a config that cannot be
 * rendered shows the shell with a placeholder, like a broken map widget.
 *
 * The export (`print`) has no static version of the list and map yet: it
 * prints the title and a pointer to the dashboard, and fetches nothing.
 */
export default function DashboardAlertsWidget({
  widget,
  print = false,
  ...card
}: AlertListWidgetProps) {
  const { t } = useTranslation();
  const spec = useMemo(
    () => alertsWidgetSpec(widget.config, card.areaAoi?.name),
    [widget.config, card.areaAoi?.name]
  );

  if (print) {
    return (
      <DashboardWidgetDocument
        title={spec?.title ?? t("dashboards.alertsWidget.title")}
        placeholder={t("dashboards.alertsWidget.printPlaceholder")}
        isDouble={card.isDouble}
      />
    );
  }

  if (!spec) {
    const { areaAoi, ...shell } = card;
    return (
      <DashboardWidgetCard
        title={t("dashboards.alertsWidget.title")}
        placeholder={t("dashboards.alertsWidget.placeholder")}
        removeMode="widget"
        {...shell}
        onRename={undefined}
      />
    );
  }

  return <AlertsCard spec={spec} {...card} />;
}

function AlertsCard({
  spec,
  ...card
}: { spec: AlertsWidgetSpec } & Omit<
  AlertListWidgetProps,
  "widget" | "print"
>) {
  const { areaAoi, ...shell } = card;
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const [confidence, setConfidence] = useState<AlertsConfidence>("all");
  const [landFilter, setLandFilter] = useState<AlertsLandFilter>("any");
  // The window asked of the backend: none at first (its default), then only
  // ever wider, to reach 30 days before the latest alert date.
  const [requestWindow, setRequestWindow] = useState<DateRange>();

  const { aoi } = spec;
  const query = useQuery<AlertsList, AlertsListError>({
    queryKey: dashboardKeys.alerts(aoi, requestWindow, landFilter),
    queryFn: () => fetchAlertsList(aoi, requestWindow, landFilter),
    ...ALERTS_LIST_QUERY,
  });
  // The rows stay on show while another list loads (a wider window, a land
  // filter) and when that load fails (the list then shows the failure above
  // them).
  const {
    list,
    failure,
    chip,
    custom,
    range,
    settledRange,
    selectChip,
    changeCustom,
  } = useAlertsPeriod(query, "new-week", chipRange);

  // The release date comes from the analytics API, the alerts date from the
  // list (the day its rows end on); each shows as soon as it is known, and a
  // failed freshness call leaves just the alerts date.
  const { data: freshness } = useIntegratedAlertsFreshness();
  const dataDatesMessage = formatFreshness(
    {
      latestAlertDate: list?.latestAlertDate,
      updatedOn: freshness?.updatedOn,
    },
    locale,
    "day-first"
  );
  const dataDates = dataDatesMessage && text(dataDatesMessage).toUpperCase();

  const rows =
    list && range ? visibleRows(rowsInRange(list.rows, range), confidence) : [];
  const view: AlertsListView =
    list && range
      ? { kind: "ready", range, bounds: sinceRange(list.anchor), failure }
      : failure
        ? { kind: "error", failure }
        : { kind: "loading" };

  // A list whose window stops short of 30 days before its anchor (the
  // backend counted from today, and the area's alerts lag it) is asked for
  // again, wider; the rows already held stay on show meanwhile. Reconciled
  // during render, like `held`: once the request reaches that far the
  // widened window is the same object, and nothing is set.
  if (list) {
    const fetched = requestWindow ?? list.window;
    const wider = widenedWindow(sinceRange(list.anchor), fetched);
    if (wider !== fetched) setRequestWindow(wider);
  }

  const paramChips = useMemo<ParamChipData[]>(
    () =>
      alertsParamChips(
        aoi.name,
        "Integrated alerts",
        tierText(TIERS[confidence].levels, t)
      ),
    [aoi.name, confidence, t]
  );

  // The rows as the table shows them: the chip's period and the tier applied
  // here, the land filter by the fetch.
  const saveCsv = () => {
    if (!range) return;
    downloadCsv(
      alertsCsv(rows, confidence),
      alertsCsvFilename(aoi.name, range)
    );
  };

  // The alerts behind those rows, one per pixel: the same period, tier and
  // land filter. The menu shows only once rows have a range.
  const downloadLocations = useAlertLocationsDownload();
  const { pointsArea } = spec;
  const saveLocations =
    pointsArea && range
      ? (format: AlertLocationsFormat) =>
          downloadLocations({
            area: pointsArea,
            range,
            confidence,
            landFilter,
            format,
          })
      : undefined;

  return (
    <DashboardWidgetCard
      title={spec.title}
      paramChips={paramChips}
      paramsAside={
        dataDates ? <AlertsDataDates label={dataDates} /> : undefined
      }
      removeMode="widget"
      {...shell}
      body={
        <Box px="8px" pb="8px">
          <DashboardAlertsList
            view={view}
            isFetching={query.isFetching && !!list}
            rows={rows}
            headline={list ? alertsHeadline(list, confidence) : undefined}
            dataset={ALERTS_DATASET}
            chip={chip}
            confidence={confidence}
            landFilter={landFilter}
            custom={custom}
            sideBySide={shell.isDouble}
            mapPane={
              <DashboardAlertsMapPane
                title={spec.title}
                layer={alertsMapLayer(spec, landFilter, settledRange)}
                aoi={areaAoi}
              />
            }
            onChip={selectChip}
            onConfidence={setConfidence}
            onLandFilter={setLandFilter}
            onCustomChange={changeCustom}
            onDownloadCsv={saveCsv}
            onDownloadLocations={saveLocations}
            onRetry={() => query.refetch()}
          />
        </Box>
      }
    />
  );
}
