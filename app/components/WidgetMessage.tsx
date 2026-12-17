import { useRef, useState, useMemo } from "react";
import {
  Box,
  Heading,
  Flex,
  Button,
  Menu,
  Dialog,
  Portal,
  CloseButton,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import {
  MicroscopeIcon as Microscope,
  ArrowsOutIcon,
  ArrowSquareOutIcon,
  SparkleIcon,
  TableIcon,
  ChartBarIcon,
  CaretDownIcon,
} from "@phosphor-icons/react";
import { DatasetInfo } from "@/src/entities/dataset";
import InsightCaption from "./InsightCaption";
import InsightChartPills from "./InsightChartPills";
import {
  exportToAI,
  AI_PROVIDERS,
  type AIProvider,
} from "@/app/utils/exportToAI";
import { toaster } from "@/src/shared/ui/toaster";
import { AI_PROVIDER_ICONS } from "@/src/shared/ui/AIProviderIcons";
import { Tooltip } from "@/src/shared/ui/tooltip";
import TableWidget from "./widgets/TableWidget";
import DatasetCardWidget from "./widgets/DatasetCardWidget";
import { ImageryCard } from "./ImageryCard";
import type { ImageryCardData } from "@/app/utils/imagery";
import ChartWidget, { AXIS_FIT_TYPES } from "./widgets/ChartWidget";
import {
  fluxTreeTableProps,
  GhgFluxTreeBody,
  isFluxTreeWidget,
} from "@/src/features/ghg-flux-tree";
import { WidgetIcons } from "../utils/widgetIcons";
import { AddToDashboardToggle } from "@/src/features/dashboards";
import {
  curatedTableHeader,
  insightTitle,
  isCuratedWidget,
  showsWorking,
  soleDataset,
  withCuratedLabels,
  type InsightWidget,
  type TableRow,
} from "@/src/entities/insight";
import { useTranslation } from "@/src/shared/lib/i18n";
import { FluxChartInfo } from "@/src/shared/ui/FluxChartInfo";
import InsightProvenanceDrawer from "./InsightProvenanceDrawer";
import VisualizationDisclaimer from "@/src/shared/ui/VisualizationDisclaimer";
import WidgetErrorBoundary from "@/src/shared/ui/WidgetErrorBoundary";
import ScrollableTableWrapper from "@/src/shared/ui/ScrollableTableWrapper";
import { AnalysisInputsChips } from "./widgets/AnalysisParameters";
import DownloadMenu from "@/src/shared/ui/DownloadMenu";
import {
  csvFilename,
  exportChartImage,
} from "@/src/shared/lib/chart-export/export-chart-image";
import { downloadCsv, rowsToCsv } from "@/src/shared/lib/csv";
import { FLUX_UNIT_COLUMN_SUFFIX } from "@/src/shared/lib/units";
import {
  NetFluxChartBody,
  csvColumnName,
  deriveNetFluxVariant,
  isNetFluxWidget,
  netFluxCsvRows,
  netFluxTableProps,
  netFluxViewKey,
  useNetFluxView,
  type NetFluxVariant,
} from "@/src/features/net-flux";

interface WidgetMessageProps {
  widget: InsightWidget;
  inWorkspace?: boolean;
  /** The host dashboard card spans both columns — chart content adapts. */
  fullWidth?: boolean;
  /**
   * The dashboard export, a read-only document: no card edge, every table
   * row, and none of the card's controls (Chart/Table, Fit y-axis,
   * Full-screen, Show working, Download, Continue in).
   */
  print?: boolean;
}

/** Y-axis with the classic break squiggle — icon for the fit-axis toggle. */
function AxisBreakIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M7 1.5v3.5" />
      <path d="M4.5 7.5l5-2" />
      <path d="M4.5 10l5-2" />
      <path d="M7 11v1.5" />
    </svg>
  );
}

interface ChartBodyProps {
  netFluxVariant: NetFluxVariant | null | undefined;
  isFluxTree: boolean;
  displayWidget: InsightWidget;
  fitYAxis: boolean;
  expanded?: boolean;
  fullWidth?: boolean;
}

function ChartBody({
  netFluxVariant,
  isFluxTree,
  displayWidget,
  fitYAxis,
  expanded,
  fullWidth,
}: ChartBodyProps) {
  if (netFluxVariant) {
    return (
      <NetFluxChartBody
        widget={displayWidget}
        variant={netFluxVariant}
        fitYAxis={fitYAxis}
        expanded={expanded}
        fullWidth={fullWidth}
      />
    );
  }
  if (isFluxTree) {
    return <GhgFluxTreeBody widget={displayWidget} />;
  }
  return (
    <ChartWidget
      widget={displayWidget}
      fitYAxis={fitYAxis}
      expanded={expanded}
      fullWidth={fullWidth}
    />
  );
}

export default function WidgetMessage({
  widget,
  inWorkspace,
  fullWidth,
  print = false,
}: WidgetMessageProps) {
  const { t } = useTranslation();
  const title = insightTitle(widget);
  const [showAsTable, setShowAsTable] = useState(false);
  const [fitYAxis, setFitYAxis] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const { open, onOpen, onClose } = useDisclosure();
  const {
    open: expanded,
    onOpen: onExpand,
    onClose: onCollapse,
  } = useDisclosure();
  // Shared with the shell toolbar, which renders the DETAIL/MEASURE pills
  // outside this card (see InsightChartPills). Hooks must run unconditionally,
  // so these sit above the dataset-card early return.
  const netFluxView = useNetFluxView(netFluxViewKey(widget));
  const isNetFlux = isNetFluxWidget(widget);
  const netFluxVariant = isNetFlux
    ? deriveNetFluxVariant(widget, netFluxView.measure)
    : null;
  // Memoize the spread operation to preserve object identity, so formatChartData's
  // stable-data assumption holds and recharts doesn't re-render on every parent render.
  const displayWidget: InsightWidget = useMemo(
    () =>
      netFluxVariant
        ? { ...widget, ...netFluxVariant }
        : withCuratedLabels(widget, t),
    [widget, netFluxVariant, t]
  );

  if (widget.type === "dataset-card") {
    return <DatasetCardWidget dataset={widget.data as DatasetInfo} />;
  }

  if (widget.type === "imagery-card") {
    return <ImageryCard imagery={widget.data as ImageryCardData} />;
  }

  const handleOpen = () => {
    onOpen();
  };

  const handleDownloadImage = async () => {
    if (!chartRef.current || exportingImage) return;
    setExportingImage(true);
    try {
      await exportChartImage(chartRef.current, widget.title);
    } catch (error) {
      console.error("Chart image export failed:", error);
      toaster.create({
        title: t("analysis.widget.imageFailed.title"),
        description: t("analysis.widget.imageFailed.description"),
        type: "error",
        duration: 4000,
      });
    } finally {
      setExportingImage(false);
    }
  };

  const handleDownloadCsv = () => {
    // The chart's own data is scaled to Mt for display; the download must
    // always report the backend's raw Mg values, so net-flux widgets read
    // their own unscaled rows. Any other chart's rows go as the backend sent
    // them, not with the names `displayWidget` shows.
    const data = isNetFlux
      ? netFluxCsvRows(widget, netFluxView.measure)
      : widget.data;
    if (!Array.isArray(data) || data.length === 0) return;
    const rows = data as Record<string, unknown>[];
    const rowKeys = Object.keys(rows[0]);
    const isFluxTree = isFluxTreeWidget(widget);
    const FLUX_TREE_VALUE_COLS = new Set(["avg_emissions", "avg_removals"]);
    const headers = isNetFlux
      ? rowKeys.map(csvColumnName)
      : isFluxTree
        ? rowKeys.map((k) =>
            FLUX_TREE_VALUE_COLS.has(k) ? `${k}_${FLUX_UNIT_COLUMN_SUFFIX}` : k
          )
        : rowKeys;
    downloadCsv(rowsToCsv(rows, headers, rowKeys), csvFilename(widget.title));
  };

  const handleExportToAI = (provider: AIProvider) => {
    const method = exportToAI(displayWidget, provider);
    if (method === "clipboard") {
      toaster.create({
        title: t("analysis.widget.promptCopied.title"),
        description: t("analysis.widget.promptCopied.description", {
          provider: AI_PROVIDERS[provider].label,
        }),
        type: "info",
        duration: 5000,
      });
    }
  };

  const chartTypes: InsightWidget["type"][] = [
    "bar",
    "stacked-bar",
    "grouped-bar",
    "line",
    "area",
    "pie",
    "scatter",
    "stacked-bar-with-line",
    "hierarchical-bar",
  ];
  const isChartType = chartTypes.includes(widget.type);
  // This chart renders its own tree + plot + legend composition rather than
  // going through ChartWidget, whose axis block assumes vertical bars.
  const isFluxTree = isFluxTreeWidget(widget);
  const isCurated = isCuratedWidget(widget);
  // Per-chart-type table display config. Other curated charts only name their
  // columns; an AI-assisted one keeps TableWidget's fully generic default.
  const tableProps = netFluxVariant
    ? netFluxTableProps(netFluxVariant, widget.xAxis, netFluxView.measure)
    : isFluxTree
      ? fluxTreeTableProps()
      : isCurated
        ? { columnLabel: curatedTableHeader(displayWidget.seriesFields) }
        : undefined;
  const hasData =
    Array.isArray(displayWidget.data) && displayWidget.data.length > 0;
  const showDisclaimer = (isChartType || widget.type === "table") && hasData;
  const supportsAxisFit = AXIS_FIT_TYPES.has(widget.type);
  return (
    <Box
      rounded="md"
      border={print ? "none" : "1px solid"}
      // Workspace/dashboard cards sit inside the light-blue Analysis shell,
      // whose design pairs the white card with the blue-10 border (#DDE2F5).
      borderColor={inWorkspace ? "#DDE2F5" : "blue.fg"}
      overflow="hidden"
      bg="neutral.100"
    >
      {!inWorkspace && (
        <Flex
          px={4}
          py={3}
          gap={2}
          bgGradient="LCLGradientLight"
          align="center"
        >
          {WidgetIcons[widget.type]}
          <Heading
            size="xs"
            fontWeight="medium"
            color="primary.fg"
            m={0}
            minW={0}
            truncate
            title={title}
          >
            {title}
          </Heading>
          {isNetFlux && <FluxChartInfo chart="overTime" />}
          {isFluxTree && <FluxChartInfo chart="average" />}
        </Flex>
      )}
      <Flex gap={3} px={print ? 0 : 4} py={2} flexDir="column">
        {/* Where the output came from (SOURCE: <dataset> or AI-ASSISTED),
            above the chart toolbar on every surface (the caption hides "Learn
            more" in print itself). The dataset is the recorded one, never the
            map's: that shows what is on screen now, not what was analyzed. */}
        <InsightCaption
          curated={isCurated}
          dataset={soleDataset(widget.analysisInputs)}
        />
        {/* Every surface with a shell of its own puts these pills above the
            card (see InsightChartPills); inline is the fallback for a host
            that has none, today only /chart-debug. */}
        {!inWorkspace && <InsightChartPills widget={widget} />}
        {/* Toolbar row — segmented toggle + full-screen */}
        {!print && (
          <Flex justify="flex-start" gap={2} flexWrap="wrap" align="center">
            {/* Segmented Chart / Table toggle */}
            {isChartType && hasData && (
              <Flex
                gap={0}
                border="1px solid"
                borderColor="border.emphasized"
                rounded="md"
                overflow="hidden"
                role="group"
                aria-label={t("analysis.widget.format")}
              >
                <Button
                  size="xs"
                  variant={!showAsTable ? "solid" : "ghost"}
                  colorPalette={!showAsTable ? "primary" : undefined}
                  onClick={() => setShowAsTable(false)}
                  h={6}
                  rounded="none"
                  fontWeight="medium"
                  aria-pressed={!showAsTable}
                >
                  <ChartBarIcon size={14} />
                  {t("analysis.widget.chart")}
                </Button>
                <Button
                  size="xs"
                  variant={showAsTable ? "solid" : "ghost"}
                  colorPalette={showAsTable ? "primary" : undefined}
                  onClick={() => setShowAsTable(true)}
                  h={6}
                  rounded="none"
                  fontWeight="medium"
                  aria-pressed={showAsTable}
                >
                  <TableIcon size={14} />
                  {t("analysis.widget.table")}
                </Button>
              </Flex>
            )}
            {/* Fit y-axis to data — only for types where a non-zero baseline
              is honest (line/area/scatter; bar lengths encode magnitude) */}
            {isChartType && hasData && supportsAxisFit && !showAsTable && (
              <Button
                size="xs"
                variant={fitYAxis ? "solid" : "outline"}
                colorPalette={fitYAxis ? "primary" : undefined}
                onClick={() => setFitYAxis((v) => !v)}
                h={6}
                rounded="sm"
                color={fitYAxis ? undefined : "neutral.500"}
                aria-pressed={fitYAxis}
                title={t("analysis.widget.fitYAxis.tooltip")}
              >
                <AxisBreakIcon />
                {t("analysis.widget.fitYAxis")}
              </Button>
            )}
            {/* Show full-screen */}
            {isChartType && hasData && (
              <Button
                size="xs"
                variant="outline"
                onClick={onExpand}
                h={6}
                rounded="sm"
                color="neutral.500"
              >
                <ArrowsOutIcon size={14} />
                {t("analysis.widget.fullScreen")}
              </Button>
            )}
          </Flex>
        )}
        {isChartType && !showAsTable && (
          <WidgetErrorBoundary fallbackTitle={t("analysis.error.chart")}>
            <Box ref={chartRef}>
              <ChartBody
                netFluxVariant={netFluxVariant}
                isFluxTree={isFluxTree}
                displayWidget={displayWidget}
                fitYAxis={fitYAxis}
                fullWidth={fullWidth}
              />
            </Box>
          </WidgetErrorBoundary>
        )}
        {isChartType && showAsTable && Array.isArray(displayWidget.data) && (
          <WidgetErrorBoundary fallbackTitle={t("analysis.error.table")}>
            <ScrollableTableWrapper>
              <TableWidget
                data={displayWidget.data as TableRow[]}
                caption={title}
                {...tableProps}
              />
            </ScrollableTableWrapper>
          </WidgetErrorBoundary>
        )}

        {widget.type === "table" && (
          <WidgetErrorBoundary fallbackTitle={t("analysis.error.table")}>
            {print ? (
              // Paper cannot scroll: every row, headers wrapping to fit.
              <TableWidget
                data={widget.data as TableRow[]}
                caption={title}
                {...tableProps}
                pageSize={Infinity}
                wrap
              />
            ) : (
              <ScrollableTableWrapper>
                <TableWidget
                  data={widget.data as TableRow[]}
                  caption={title}
                  {...tableProps}
                />
              </ScrollableTableWrapper>
            )}
          </WidgetErrorBoundary>
        )}
        {/* Bottom action row — provenance + download + continue in AI */}
        {(isChartType || widget.type === "table") && hasData && !print && (
          <Flex justify="flex-start" gap={1} flexWrap="wrap" align="center">
            {showsWorking(widget) && (
              <Tooltip
                content={t("analysis.widget.showWorking.tooltip")}
                variant="dark"
                showArrow
                positioning={{ placement: "top" }}
                openDelay={300}
              >
                <Button
                  size="xs"
                  variant="outline"
                  onClick={handleOpen}
                  bg={open ? "bg.info" : undefined}
                  borderColor={open ? "border.info" : undefined}
                  color="neutral.500"
                  h={6}
                  rounded="sm"
                  _hover={{ bg: open ? "blue.100" : undefined }}
                  aria-label={t("analysis.widget.showWorking.tooltip")}
                >
                  <Microscope size={12} />
                  {t("analysis.widget.showWorking")}
                </Button>
              </Tooltip>
            )}
            <DownloadMenu
              onCsv={handleDownloadCsv}
              onImage={
                isChartType && !showAsTable ? handleDownloadImage : undefined
              }
              loading={exportingImage}
            />
            <Menu.Root positioning={{ strategy: "fixed" }}>
              <Menu.Trigger asChild>
                <Button
                  size="xs"
                  variant="outline"
                  h={6}
                  rounded="sm"
                  color="neutral.500"
                  px={2}
                  aria-label={t("analysis.widget.askAi")}
                >
                  <SparkleIcon size={10} />
                  {t("analysis.widget.continueIn")}
                  <CaretDownIcon size={10} />
                </Button>
              </Menu.Trigger>
              <Menu.Positioner>
                <Menu.Content minW="140px">
                  {(Object.keys(AI_PROVIDERS) as AIProvider[]).map(
                    (provider) => {
                      const ProviderIcon = AI_PROVIDER_ICONS[provider];
                      return (
                        <Menu.Item
                          key={provider}
                          value={provider}
                          onSelect={() => handleExportToAI(provider)}
                          color="fg.muted"
                          aria-label={t("analysis.widget.continueInProvider", {
                            provider: AI_PROVIDERS[provider].label,
                          })}
                        >
                          <Flex
                            w="full"
                            align="center"
                            justify="space-between"
                            gap={2}
                          >
                            <Flex align="center" gap={2}>
                              <Box as="span" color="neutral.600">
                                <ProviderIcon size={14} />
                              </Box>
                              {AI_PROVIDERS[provider].label}
                            </Flex>
                            <Box as="span" color="neutral.600">
                              <ArrowSquareOutIcon size={11} />
                            </Box>
                          </Flex>
                        </Menu.Item>
                      );
                    }
                  )}
                </Menu.Content>
              </Menu.Positioner>
            </Menu.Root>
            {/* Chat cards only: workspace/dashboard cards manage widgets via
                their own shell (drag/resize/remove), so no toggle there. */}
            {!inWorkspace && widget.insightId && (
              <AddToDashboardToggle insightId={widget.insightId} />
            )}
          </Flex>
        )}
        {showDisclaimer && !inWorkspace && !isCurated && (
          <VisualizationDisclaimer />
        )}
      </Flex>
      <InsightProvenanceDrawer
        isOpen={open}
        onClose={onClose}
        generation={widget.generation}
        title={widget.title}
      />
      {isChartType && (
        <Dialog.Root
          open={expanded}
          onOpenChange={(e) => !e.open && onCollapse()}
          size="cover"
        >
          <Portal>
            <Dialog.Backdrop />
            <Dialog.Positioner>
              <Dialog.Content p={4}>
                <Dialog.Header px={0} pt={0} pb={3}>
                  <Flex align="center" gap={2}>
                    {WidgetIcons[widget.type]}
                    <Dialog.Title fontSize="md" fontWeight="medium">
                      {title}
                    </Dialog.Title>
                  </Flex>
                  <Dialog.CloseTrigger
                    asChild
                    position="absolute"
                    top={3}
                    right={3}
                  >
                    <CloseButton
                      size="sm"
                      aria-label={t("analysis.widget.closeFullScreen")}
                    />
                  </Dialog.CloseTrigger>
                </Dialog.Header>
                <Dialog.Body
                  px={0}
                  pb={0}
                  display="flex"
                  flexDirection={{ base: "column", md: "row" }}
                  gap={6}
                  minH={0}
                  overflow="auto"
                >
                  <Box flex="1" minW={0}>
                    <WidgetErrorBoundary
                      fallbackTitle={t("analysis.error.chart")}
                    >
                      <ChartBody
                        netFluxVariant={netFluxVariant}
                        isFluxTree={isFluxTree}
                        displayWidget={displayWidget}
                        fitYAxis={fitYAxis}
                        expanded
                      />
                    </WidgetErrorBoundary>
                  </Box>
                  {(widget.description ||
                    widget.analysisInputs ||
                    widget.datasetName) && (
                    <Flex
                      direction="column"
                      gap={4}
                      w={{ base: "100%", md: "300px" }}
                      flexShrink={0}
                      borderLeftWidth={{ base: 0, md: "1px" }}
                      borderTopWidth={{ base: "1px", md: 0 }}
                      borderColor="border"
                      pl={{ base: 0, md: 5 }}
                      pt={{ base: 4, md: 1 }}
                      overflowY="auto"
                    >
                      {widget.description && (
                        <Box>
                          <Heading size="xs" mb={1}>
                            {t("analysis.widget.about")}
                          </Heading>
                          <Text fontSize="sm" color="fg.muted">
                            {widget.description}
                          </Text>
                        </Box>
                      )}
                      {widget.analysisInputs && (
                        <Box>
                          <Heading size="xs" mb={2}>
                            {t("analysis.params.toggle")}
                          </Heading>
                          <AnalysisInputsChips inputs={widget.analysisInputs} />
                        </Box>
                      )}
                      {widget.datasetName && (
                        <Box>
                          <Heading size="xs" mb={1}>
                            {t("analysis.widget.dataset")}
                          </Heading>
                          <Text fontSize="sm" color="fg.muted">
                            {widget.datasetName}
                          </Text>
                        </Box>
                      )}
                      {!isCurated && (
                        <Box mt="auto">
                          <VisualizationDisclaimer />
                        </Box>
                      )}
                    </Flex>
                  )}
                </Dialog.Body>
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
      )}
    </Box>
  );
}
