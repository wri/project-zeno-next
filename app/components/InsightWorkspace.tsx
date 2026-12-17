import { useState, useEffect, useMemo } from "react";
import {
  Box,
  Flex,
  Text,
  Heading,
  IconButton,
  Skeleton,
  SkeletonText,
  Progress,
} from "@chakra-ui/react";
import {
  CaretDownIcon,
  CaretUpIcon,
  ArrowArcLeftIcon,
  ArrowArcRightIcon,
  SpinnerGapIcon,
  ChartLineIcon,
} from "@phosphor-icons/react";
import useInsightStore from "@/app/store/insightStore";
import { insightTitle, orderInsightsForPager } from "@/src/entities/insight";
import useChatStore from "@/app/store/chatStore";
import WidgetMessage from "./WidgetMessage";
import {
  ChartCardSkeleton,
  skeletonToneCss,
} from "@/src/shared/ui/ChartCardSkeleton";
import { Tooltip } from "@/src/shared/ui/tooltip";
import AnalysisParametersToggle, {
  AnalysisInputsChips,
} from "./widgets/AnalysisParameters";
import {
  collapseNetFluxSiblings,
  isNetFluxWidget,
  useNetFluxDetailSelection,
} from "@/src/features/net-flux";
import {
  FLUX_TREE_CARD_WIDTH,
  isFluxTreeWidget,
} from "@/src/features/ghg-flux-tree";
import InsightChartPills, { hasChartPills } from "./InsightChartPills";
import { TOUR_ANCHORS, tourAnchor } from "@/src/shared/lib/tour-anchors";
import { useTranslation } from "@/src/shared/lib/i18n";
import { FluxChartInfo } from "@/src/shared/ui/FluxChartInfo";

/**
 * Placeholder shown while the very first analysis is generating (no chart in
 * the store yet). Mirrors the real card's layout — indeterminate top bar,
 * title, summary lines, toolbar, chart body and nav — so the panel doesn't
 * jump when the chart replaces it.
 */
function WorkspaceSkeleton() {
  return (
    <Box
      // The onboarding tour spotlights the chart's place while it loads.
      {...tourAnchor(TOUR_ANCHORS.insightWorkspace)}
      flex="0 1 auto"
      minH="0"
      overflowY="auto"
      w="100%"
      bg="bg.panel"
      border="1px solid"
      borderColor="#DDE2F5"
      rounded="4px"
      pointerEvents="all"
      display="flex"
      flexDirection="column"
      overflow="hidden"
      css={skeletonToneCss}
    >
      {/* Indeterminate loading bar pinned to the top edge */}
      <Progress.Root value={null} size="xs" colorPalette="primary">
        <Progress.Track bg="transparent" h="3px">
          <Progress.Range />
        </Progress.Track>
      </Progress.Root>

      {/* Title placeholder */}
      <Box px={4} pt={4} pb={2}>
        <Skeleton h="16px" w="55%" rounded="sm" />
      </Box>

      {/* Summary lines placeholder */}
      <Box px={4} pb={3}>
        <SkeletonText noOfLines={2} gap="3" />
      </Box>

      {/* Toolbar + chart body placeholder, shared with the dashboard grid */}
      <ChartCardSkeleton />

      {/* Nav footer placeholder */}
      <Flex px={4} py={2} justify="space-between" align="center">
        <Skeleton boxSize="32px" rounded="md" />
        <Skeleton boxSize="32px" rounded="md" />
      </Flex>
    </Box>
  );
}

export default function InsightWorkspace() {
  const { t } = useTranslation();
  const allInsights = useInsightStore((state) => state.insights);
  const netFluxDetail = useNetFluxDetailSelection();
  // Two passes to get the pager list. First: the three LGMS time-series
  // roll-ups are one analysis shown three ways, so they collapse to a single
  // entry whose DETAIL pill switches between them — otherwise the pager and
  // the pill would be two ways to do the same thing. Every other insight
  // passes through untouched. Then: newest analysis first, but the charts
  // within one analysis left in the order the backend sent them, since they
  // are all the same age and `position` is the intended reading order.
  const insights = useMemo(
    () =>
      orderInsightsForPager(
        collapseNetFluxSiblings(allInsights, netFluxDetail)
      ),
    [allInsights, netFluxDetail]
  );
  // Drive the loading affordances off the insight-specific flag, not the
  // request-wide isLoading: the skeleton/spinner should appear only while an
  // insight is actually being generated, not for every prompt.
  const isGeneratingInsight = useChatStore(
    (state) => state.isGeneratingInsight
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  // In the store, not local state, so a chat request can tell the agent
  // which chart is on screen (view_context.focused_insight).
  const isCollapsed = useInsightStore((state) => state.isWorkspaceCollapsed);
  const setWorkspaceCollapsed = useInsightStore(
    (state) => state.setWorkspaceCollapsed
  );
  const setFocusedWidgetId = useInsightStore(
    (state) => state.setFocusedWidgetId
  );
  const [paramsExpanded, setParamsExpanded] = useState(false);

  useEffect(() => {
    setCurrentIndex(0);
  }, [insights.length]);

  // Only this component knows the pager order, so it publishes the chart on
  // show. Unmounting shows nothing and resets the card, as local state did.
  const focusedWidgetId = insights[currentIndex]?.id ?? null;
  useEffect(() => {
    setFocusedWidgetId(focusedWidgetId);
  }, [focusedWidgetId, setFocusedWidgetId]);
  useEffect(
    () => () => {
      setFocusedWidgetId(null);
      setWorkspaceCollapsed(false);
    },
    [setFocusedWidgetId, setWorkspaceCollapsed]
  );

  const total = insights.length;
  // First analysis still generating: no chart to show yet, so present a
  // skeleton card instead of an empty gap. Once a chart lands (total > 0),
  // the normal card renders and the header "INSIGHTS LOADING" indicator
  // covers any subsequent regeneration. Gated on isGeneratingInsight so the
  // skeleton appears only once the agent commits to generate_insights — not
  // immediately on every prompt.
  if (total === 0) {
    if (!isGeneratingInsight) return null;
    return <WorkspaceSkeleton />;
  }

  // `insights` is already in pager order, so index 0 is the lead entry.
  const widget = insights[currentIndex];
  const title = insightTitle(widget);
  const isNetFlux = isNetFluxWidget(widget);
  const isFluxTree = isFluxTreeWidget(widget);
  const inputs = widget.analysisInputs;
  // currentIndex 0 = newest (shown as "1 of N"). The Left/Prev arrow
  // disables at 1/N; Right/Next advances through the stack to older entries.
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex < total - 1;

  // Arrow keys page through insights while focus is anywhere in the card,
  // mirroring the prev/next buttons. Charts/menus don't consume arrows, so
  // this doesn't conflict with inner widgets.
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (total <= 1) return;
    if (e.key === "ArrowLeft" && canGoPrev) {
      e.preventDefault();
      setCurrentIndex((i) => i - 1);
    } else if (e.key === "ArrowRight" && canGoNext) {
      e.preventDefault();
      setCurrentIndex((i) => i + 1);
    }
  };

  return (
    /* Card is the scroll container: grows to content, scrolls when flex-shrunk */
    <Box
      {...tourAnchor(TOUR_ANCHORS.insightWorkspace)}
      flex="0 1 auto"
      minH="0"
      overflowY="auto"
      /* The flux tree carries three columns — labels, plot, values — and needs
         more room than the 420px overlay column gives (`Map.tsx`), which
         otherwise leaves its label column too narrow to read. It is the only
         insight that asks for this, so the card widens just for it and every
         other insight keeps the column width.

         Growing leftward, not rightward: the overlay column is right-anchored,
         so `alignSelf` pins this to its right edge and the extra width extends
         back over the map. Below `md` the column already spans the viewport. */
      w={{
        base: "100%",
        md: isFluxTree ? `${FLUX_TREE_CARD_WIDTH}px` : "100%",
      }}
      maxW={{ base: "100%", md: "calc(100vw - 2rem)" }}
      alignSelf={{ base: "stretch", md: "flex-end" }}
      transition="width 150ms ease-out"
      bg="primary.25"
      border="1px solid"
      borderColor="#DDE2F5"
      rounded="4px"
      pointerEvents="all"
      display="flex"
      flexDirection="column"
      onKeyDown={handleKeyDown}
    >
      {/* Header — sticky so it never scrolls away */}
      <Flex
        position="sticky"
        top={0}
        zIndex={1}
        bg="primary.25"
        h="28px"
        px="16px"
        py="6px"
        gap="8px"
        justify="space-between"
        align="center"
        borderBottom="1px solid"
        borderColor="#DDE2F5"
      >
        <Flex
          align="center"
          gap="8px"
          h="16px"
          flexWrap="nowrap"
          overflow="hidden"
        >
          <ChartLineIcon size={12} color="#0049AA" weight="thin" />
          <Text
            fontSize="10px"
            fontFamily="mono"
            fontWeight="normal"
            lineHeight="16px"
            letterSpacing="0.03em"
            color="fg.muted"
            whiteSpace="nowrap"
          >
            {t("analysis.card.label")}
          </Text>
        </Flex>
        <Flex align="center" gap="8px" flexShrink={0}>
          {isGeneratingInsight && (
            <Flex align="center" gap="4px">
              <Box
                animation="spin 1s infinite"
                animationTimingFunction="steps(8, end)"
              >
                <SpinnerGapIcon
                  size={12}
                  color="var(--chakra-colors-fg-muted)"
                />
              </Box>
              <Text
                fontSize="10px"
                fontFamily="mono"
                lineHeight="16px"
                letterSpacing="0.03em"
                color="fg.muted"
                whiteSpace="nowrap"
              >
                {t("analysis.workspace.loading")}
              </Text>
            </Flex>
          )}
          <IconButton
            size="2xs"
            variant="ghost"
            h="16px"
            minW="16px"
            w="16px"
            color="#656E7B"
            aria-label={
              isCollapsed
                ? t("analysis.workspace.expand")
                : t("analysis.workspace.collapse")
            }
            flexShrink={0}
            onClick={() => setWorkspaceCollapsed(!isCollapsed)}
          >
            {isCollapsed ? (
              <CaretDownIcon size={12} weight="bold" />
            ) : (
              <CaretUpIcon size={12} weight="bold" />
            )}
          </IconButton>
        </Flex>
      </Flex>

      {!isCollapsed && (
        <>
          {/* Keyed on the active insight so switching re-runs the entry
              animation; the media query keeps it off under reduced motion. */}
          <Box
            key={widget.id ?? currentIndex}
            css={{
              "@media (prefers-reduced-motion: no-preference)": {
                animationName: "fadeSlideIn",
                animationDuration: "240ms",
                animationTimingFunction: "ease-out",
              },
            }}
          >
            {/* Title row */}
            <Flex px={4} py={1} justify="space-between" align="flex-start">
              <Flex align="center" gap="6px" flex={1} minW={0} mr={2}>
                <Heading
                  size="sm"
                  fontWeight="semibold"
                  color="primary.fg"
                  minW={0}
                  truncate
                  title={title}
                  mb={0}
                >
                  {title}
                </Heading>
                {isNetFlux && <FluxChartInfo chart="overTime" />}
                {isFluxTree && <FluxChartInfo chart="average" />}
              </Flex>
              {inputs && (
                <AnalysisParametersToggle
                  expanded={paramsExpanded}
                  onToggle={() => setParamsExpanded((v) => !v)}
                />
              )}
            </Flex>

            {/* What was analyzed: the recorded inputs, or a note */}
            {inputs && paramsExpanded && (
              <Box px={4} py={2}>
                <AnalysisInputsChips inputs={inputs} />
              </Box>
            )}

            {/* Per-widget-type controls, rendered on the shell above the card
                (the design calls this frame the "widget toolbar"). */}
            {hasChartPills(widget) && (
              <Box px={2} pb={2}>
                <InsightChartPills widget={widget} showDivider />
              </Box>
            )}

            {/* Inner chart card */}
            <Box px={2} pt={0} pb={2}>
              <WidgetMessage widget={widget} inWorkspace />
            </Box>
          </Box>

          {/* Navigation footer — sticky so it never scrolls away */}
          {total > 1 && (
            <Flex
              position="sticky"
              bottom={0}
              zIndex={1}
              bg="primary.25"
              px={4}
              py={2}
              borderTop="1px solid"
              borderColor="#DDE2F5"
              justify="space-between"
              align="center"
            >
              <Tooltip
                content={`${t("analysis.workspace.previous")} (←)`}
                openDelay={400}
              >
                <IconButton
                  size="xs"
                  variant="ghost"
                  border="1px solid"
                  borderColor="border.emphasized"
                  aria-label={t("analysis.workspace.previous")}
                  disabled={!canGoPrev}
                  onClick={() => setCurrentIndex((i) => i - 1)}
                >
                  <ArrowArcLeftIcon size={14} />
                </IconButton>
              </Tooltip>
              <Text
                fontSize="xs"
                color="neutral.500"
                aria-live="polite"
                css={{ fontVariantNumeric: "tabular-nums" }}
              >
                {t("analysis.workspace.counter", {
                  index: currentIndex + 1,
                  total,
                })}
              </Text>
              <Tooltip
                content={`${t("analysis.workspace.next")} (→)`}
                openDelay={400}
              >
                <IconButton
                  size="xs"
                  variant="ghost"
                  border="1px solid"
                  borderColor="border.emphasized"
                  aria-label={t("analysis.workspace.next")}
                  disabled={!canGoNext}
                  onClick={() => setCurrentIndex((i) => i + 1)}
                >
                  <ArrowArcRightIcon size={14} />
                </IconButton>
              </Tooltip>
            </Flex>
          )}
        </>
      )}
    </Box>
  );
}
