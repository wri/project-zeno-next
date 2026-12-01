import { useEffect, useMemo, useState } from "react";
import { Box } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";

import {
  useLocale,
  useMessageText,
  useTranslation,
} from "@/src/shared/lib/i18n";

import {
  areaChip,
  datasetChip,
  type ParamChipData,
} from "@/app/components/widgets/analysis-params-utils";
import { downloadCsv } from "@/src/shared/lib/csv";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { fetchAlertsList, type AlertsListError } from "../api/alerts";
import type { Dashboard, DashboardWidget } from "../api/schemas";
import { dashboardKeys } from "../hooks/dashboardKeys";
import { useIntegratedAlertsFreshness } from "../hooks/useIntegratedAlertsFreshness";
import { formatFreshness } from "../lib/alerts-summary";
import {
  alertsCsv,
  alertsCsvFilename,
  alertsHeadline,
  alertsMapLayer,
  alertsWidgetSpec,
  chipRange,
  confidenceTiers,
  TIERS,
  rowsInRange,
  sinceRange,
  visibleRows,
  widenedWindow,
  type AlertLocationsFormat,
  type AlertsChip,
  type AlertsConfidence,
  type AlertsLandFilter,
  type AlertsList,
  type AlertsWidgetSpec,
} from "../lib/alertsWidgets";
import { AlertsDataDates } from "./AlertsDataDates";
import DashboardAlertsList, {
  type AlertsListView,
} from "./DashboardAlertsList";
import DashboardAlertsMapPane from "./DashboardAlertsMapPane";
import DashboardWidgetCard from "./DashboardWidgetCard";
import DashboardWidgetDocument from "./DashboardWidgetDocument";
import { useAlertLocationsDownload } from "./useAlertLocationsDownload";

/** A list stays fresh for a few hours: the data moves once a day. */
const ALERTS_STALE_MS = 3 * 60 * 60 * 1000;

/**
 * How long a custom range must stand before the map redraws for it. A date
 * input commits on every keystroke, and the dates on the way to
 * "01/08/2026" ("01/09/2026", with last month's digits still in place) are
 * complete dates of their own; each would be a tile reload.
 */
const CUSTOM_SETTLE_MS = 400;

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
}: { widget: DashboardWidget; print?: boolean } & CardProps) {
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
    return (
      <DashboardWidgetCard
        title={t("dashboards.alertsWidget.title")}
        placeholder={t("dashboards.alertsWidget.placeholder")}
        removeMode="widget"
        isOwner={card.isOwner}
        isDouble={card.isDouble}
        onArmDrag={card.onArmDrag}
        onToggleSize={card.onToggleSize}
        onRemove={card.onRemove}
      />
    );
  }

  return <AlertsCard spec={spec} {...card} />;
}

function AlertsCard({
  spec,
  areaAoi,
  isOwner,
  isDouble,
  onArmDrag,
  onToggleSize,
  onRename,
  onRemove,
}: { spec: AlertsWidgetSpec } & CardProps) {
  const { t } = useTranslation();
  const text = useMessageText();
  const locale = useLocale();
  const [chip, setChip] = useState<AlertsChip>("new-week");
  const [confidence, setConfidence] = useState<AlertsConfidence>("all");
  const [landFilter, setLandFilter] = useState<AlertsLandFilter>("any");
  const [custom, setCustom] = useState<DateRange>();
  // The custom range once the typing has paused: the list filters off
  // `custom` at once, the map follows this one.
  const [settledCustom, setSettledCustom] = useState<DateRange>();
  // The window asked of the backend: none at first (its default), then only
  // ever wider, to reach 30 days before the latest alert date.
  const [requestWindow, setRequestWindow] = useState<DateRange>();

  const { aoi } = spec;
  const query = useQuery<AlertsList, AlertsListError>({
    queryKey: dashboardKeys.alerts(aoi, requestWindow, landFilter),
    queryFn: () => fetchAlertsList(aoi, requestWindow, landFilter),
    staleTime: ALERTS_STALE_MS,
    // A failed pull is a failed analytics job: retrying it blind would only
    // repeat the wait. The list offers a Retry button instead.
    retry: false,
  });

  // The last list that arrived, so the rows the user is reading stay on show
  // while another list loads (a wider window, a land filter) and when that
  // load fails (the list then shows the failure above them). Reconciled
  // during render, like the card's rename override.
  const [held, setHeld] = useState<AlertsList>();
  if (query.data && query.data !== held) setHeld(query.data);
  const list = query.data ?? held;
  const failure = query.error ?? undefined;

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

  const range = list ? chipRange(chip, list, custom) : undefined;
  const settledRange = useMemo(
    () => (list ? chipRange(chip, list, settledCustom) : undefined),
    [list, chip, settledCustom]
  );
  const rows =
    list && range ? visibleRows(rowsInRange(list.rows, range), confidence) : [];
  const view: AlertsListView =
    list && range
      ? { kind: "ready", range, anchor: list.anchor, failure }
      : failure
        ? { kind: "error", failure }
        : { kind: "loading" };

  const selectChip = (next: AlertsChip) => {
    if (!list) return;
    // The custom dates open on the period on show, so there is something to
    // adjust from.
    if (next === "custom" && !custom) {
      const opening = chipRange(chip, list);
      setCustom(opening);
      setSettledCustom(opening);
    }
    setChip(next);
  };

  // The list pane has already judged the range (inside the 30 days, in
  // order), so it is taken as it comes.
  const changeCustom = (next: DateRange) => {
    setCustom(next);
    setChip("custom");
  };

  // Once the typing has paused, the map follows the custom range.
  useEffect(() => {
    if (custom === settledCustom) return;
    const timer = setTimeout(() => setSettledCustom(custom), CUSTOM_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [custom, settledCustom]);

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

  // The params row, as an analysis card's: the area and dataset chips every
  // chart carries, and the tier on show.
  const paramChips = useMemo<ParamChipData[]>(
    () => [
      areaChip(aoi.name),
      datasetChip("Integrated alerts"),
      {
        label: "CONFIDENCE",
        value: confidenceTiers(confidence)
          .map((tier) => t(TIERS[tier].label))
          .join(" · "),
        colorScheme: "purple",
      },
    ],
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
      isOwner={isOwner}
      isDouble={isDouble}
      onArmDrag={onArmDrag}
      onToggleSize={onToggleSize}
      onRename={onRename}
      onRemove={onRemove}
      body={
        <Box px="8px" pb="8px">
          <DashboardAlertsList
            view={view}
            isFetching={query.isFetching && !!list}
            rows={rows}
            headline={list ? alertsHeadline(list, confidence) : undefined}
            chip={chip}
            confidence={confidence}
            landFilter={landFilter}
            custom={custom}
            sideBySide={isDouble}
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
