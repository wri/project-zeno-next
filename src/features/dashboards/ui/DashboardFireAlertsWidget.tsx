import { useMemo, useState } from "react";
import { Box } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";

import {
  areaChip,
  datasetChip,
  type ParamChipData,
} from "@/app/components/widgets/analysis-params-utils";
import type { AnalyzedDataset } from "@/src/entities/insight";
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
import type { Dashboard, DashboardWidget } from "../api/schemas";
import { formatFreshness } from "../lib/alerts-summary";
import {
  alertsCsvFilename,
  rowsInRange,
  widenedWindow,
} from "../lib/alertsWidgets";
import {
  FIRE_TIERS,
  fireAlertsCsv,
  fireAlertsHeadline,
  fireAlertsMapLayer,
  fireAlertsWidgetSpec,
  fireChipRange,
  type FireAlertsChip,
  type FireAlertsConfidence,
  type FireAlertsList,
  type FireAlertsWidgetSpec,
} from "../lib/fireAlertsWidgets";
import { AlertsDataDates } from "./AlertsDataDates";
import DashboardAlertsMapPane from "./DashboardAlertsMapPane";
import DashboardFireAlertsList, {
  type FireAlertsListView,
} from "./DashboardFireAlertsList";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardWidgetDocument from "./DashboardWidgetDocument";
import { useSettledValue } from "./useSettledValue";

/** A list stays fresh for a few hours: the data moves once a day. */
const FIRE_ALERTS_STALE_MS = 3 * 60 * 60 * 1000;

/** The fire data's tooltip: new data arrives every day. */
const FIRE_DATA_TOOLTIP = {
  labelKey: "dashboards.fireAlerts.dataTooltip.label",
  bodyKey: "dashboards.fireAlerts.dataTooltip",
} as const;

interface CardProps {
  areaAoi?: Dashboard["aois"][number];
  isOwner: boolean;
  isDouble: boolean;
  onArmDrag: (event: React.PointerEvent) => void;
  onToggleSize: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
}

/**
 * The `widget_type: "fire_alerts"` card (PZB-1756): the live VIIRS fire
 * alerts list beside the fire alerts map, in the one shell every widget
 * draws, as the integrated alerts card does. The two panes share one date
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
 * The Download menu saves the daily totals on show, as the integrated alerts
 * card does; there are no alert locations to offer, as no VIIRS points
 * endpoint exists.
 *
 * The export (`print`) has no static version of the list and map: it prints
 * the title and a pointer to the dashboard, and fetches nothing.
 */
export default function DashboardFireAlertsWidget({
  widget,
  print = false,
  ...card
}: { widget: DashboardWidget; print?: boolean } & CardProps) {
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
    return (
      <DashboardWidgetCard
        title={title}
        placeholder={t("dashboards.fireAlertsWidget.placeholder")}
        removeMode="widget"
        isOwner={card.isOwner}
        isDouble={card.isDouble}
        onArmDrag={card.onArmDrag}
        onToggleSize={card.onToggleSize}
        onRemove={card.onRemove}
      />
    );
  }

  return <FireAlertsCard spec={spec} title={title} {...card} />;
}

function FireAlertsCard({
  spec,
  title,
  areaAoi,
  isOwner,
  isDouble,
  onArmDrag,
  onToggleSize,
  onRename,
  onRemove,
}: { spec: FireAlertsWidgetSpec; title: string } & CardProps) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const [chip, setChip] = useState<FireAlertsChip>("new-day");
  const [confidence, setConfidence] = useState<FireAlertsConfidence>("all");
  const [custom, setCustom] = useState<DateRange>();
  // The custom range once the typing has paused: the list filters off
  // `custom` at once, the map and any wider fetch follow this one.
  const [settledCustom, settleCustom] = useSettledValue(custom);
  // The window asked of the backend: none at first (its default), then only
  // ever wider, to cover a settled custom range.
  const [requestWindow, setRequestWindow] = useState<DateRange>();

  const { aoi } = spec;
  const query = useQuery<FireAlertsList, AlertsListError>({
    queryKey: dashboardKeys.fireAlerts(aoi, requestWindow),
    queryFn: () => fetchFireAlertsList(aoi, requestWindow),
    staleTime: FIRE_ALERTS_STALE_MS,
    // A failed pull is a failed analytics job: retrying it blind would only
    // repeat the wait. The list offers a Retry button instead.
    retry: false,
  });

  // The last list that arrived, so the rows the user is reading stay on show
  // while a wider window loads and when that load fails. Reconciled during
  // render, as the alerts card does.
  const [held, setHeld] = useState<FireAlertsList>();
  if (query.data && query.data !== held) setHeld(query.data);
  const list = query.data ?? held;
  const failure = query.error ?? undefined;

  // Only the alerts date: the fire data has no release date to show.
  const dataDatesMessage = formatFreshness(
    { latestAlertDate: list?.latestAlertDate },
    locale,
    "day-first"
  );
  const dataDates = dataDatesMessage && text(dataDatesMessage).toUpperCase();

  const range = list ? fireChipRange(chip, list, custom) : undefined;
  const settledRange = useMemo(
    () => (list ? fireChipRange(chip, list, settledCustom) : undefined),
    [list, chip, settledCustom]
  );
  const rows = list && range ? rowsInRange(list.rows, range) : [];
  const view: FireAlertsListView =
    list && range
      ? { kind: "ready", range, latestAlertDate: list.latestAlertDate, failure }
      : failure
        ? { kind: "error", failure }
        : { kind: "loading" };

  const selectChip = (next: FireAlertsChip) => {
    if (!list) return;
    // The custom dates open on the period on show, so there is something to
    // adjust from, and nothing new to fetch or draw.
    if (next === "custom" && !custom) {
      const opening = fireChipRange(chip, list);
      setCustom(opening);
      settleCustom(opening);
    }
    setChip(next);
  };

  // The list pane has already judged the range (inside the data, in order),
  // so it is taken as it comes.
  const changeCustom = (next: DateRange) => {
    setCustom(next);
    setChip("custom");
  };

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

  // The params row, as the alerts card's: the area, the dataset and the
  // confidence choice on show.
  const paramChips = useMemo<ParamChipData[]>(
    () => [
      areaChip(aoi.name),
      datasetChip(spec.datasetName),
      {
        label: "CONFIDENCE",
        value: t(FIRE_TIERS[confidence].labelKey),
        colorScheme: "purple",
      },
    ],
    [aoi.name, spec.datasetName, confidence, t]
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

  const dataset = useMemo<AnalyzedDataset>(
    () => ({ id: spec.layer.datasetId, name: spec.datasetName }),
    [spec.layer.datasetId, spec.datasetName]
  );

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
      isOwner={isOwner}
      isDouble={isDouble}
      onArmDrag={onArmDrag}
      onToggleSize={onToggleSize}
      onRename={onRename}
      onRemove={onRemove}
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
            sideBySide={isDouble}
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
