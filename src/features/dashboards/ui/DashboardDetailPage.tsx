import { useParams } from "@/src/shared/lib/router";
import { useTranslation } from "@/src/shared/lib/i18n";
import { useEffect } from "react";
import { Box, Container, Flex, Spinner, Text } from "@chakra-ui/react";

import ChatPanel from "@/app/ChatPanel";
import { getDashboardContentLeftPx } from "@/src/shared/lib/exploration-layout/exploration-layout";
import useAgentProfileStore from "@/app/store/agentProfileStore";
import useAuthStore from "@/app/store/authStore";
import useSidebarStore from "@/app/store/sidebarStore";
import useViewContextStore from "@/app/store/viewContextStore";
import { useZapMode } from "@/src/features/zap";
import usePinnedHeader from "../hooks/usePinnedHeader";
import { hasDashboardContent } from "../lib/widgets";
import { useDashboard } from "./dashboardQueries";
import { usePendingInsightWidgets } from "./usePendingInsightWidget";
import DashboardBreadcrumb from "./DashboardBreadcrumb";
import DashboardEmptyStateHero from "./DashboardEmptyStateHero";
import DashboardFooter from "./DashboardFooter";
import DashboardHeader from "./DashboardHeader";
import DashboardPinnedHeader from "./DashboardPinnedHeader";
import DashboardWidgetsGrid from "./DashboardWidgetsGrid";
import { HERO_BAND_PROPS } from "./heroGrid";
import WeeklyAlertsStrip from "./WeeklyAlertsStrip";

export default function DashboardDetailPage() {
  const { t } = useTranslation();
  const params = useParams<{ id: string }>();
  const dashboardId = params?.id ?? "";
  const { data: dashboard, isLoading, isError } = useDashboard(dashboardId);
  const isChatFullSize = useSidebarStore((s) => s.isChatFullSize);
  const userId = useAuthStore((s) => s.userId);
  const isOwner = !!userId && userId === dashboard?.user_id;
  // Zap mode has no chat column: the page centers and the zap bar sits at
  // the bottom center.
  const { active: zapMode } = useZapMode();
  const contentLeftPx = zapMode ? 0 : getDashboardContentLeftPx(isChatFullSize);
  // The chat is a fixed overlay on the left (compact or full-size), so the
  // page content pads past it and its centered container re-centers in the
  // remaining space. Duration matches the chat's own resize animation.
  const contentInsetProps = {
    pl: { base: 0, md: `${contentLeftPx}px` },
    transition: "padding-left 0.2s ease-in-out",
  };
  const { sentinelRef, pinned } = usePinnedHeader();
  // A curated analysis being added counts as content: the grid must take over
  // from the empty-state hero as soon as its loading module has something to
  // show, not once the whole run-then-add chain has landed.
  const pendingWidgets = usePendingInsightWidgets(dashboardId);
  const hasContent =
    !!dashboard &&
    hasDashboardContent(dashboard, {
      isOwner,
      pendingCount: pendingWidgets.length,
    });
  // The footer's white band runs under a populated dashboard; an empty one
  // carries the footer inside its hero instead, and a viewer gets none.
  const showFooterBand = hasContent && isOwner;

  useEffect(() => {
    // The dashboard agent tools are gated behind ?agent_profile=…; capture it
    // here too, since a direct dashboard landing never mounts the app chat
    // layout (the only other capture point).
    useAgentProfileStore.getState().initFromUrl();
  }, []);

  useEffect(() => {
    // Report this surface to the agent on every chat request ("this
    // dashboard" scoping, add_to_dashboard default target). The name rides
    // along once the query resolves so the agent can name the dashboard
    // without a DB read.
    if (!dashboardId) return;
    useViewContextStore.getState().setViewContext({
      page: "dashboard",
      dashboard_id: dashboardId,
      ...(dashboard?.name && { dashboard_name: dashboard.name }),
    });
  }, [dashboardId, dashboard?.name]);

  return (
    <Box
      bg="#F4F5F6"
      minH="calc(100vh - 40px)"
      // A column so the footer band can stretch to the bottom of the page.
      display="flex"
      flexDir="column"
      // 24px nav-to-breadcrumb per the Figma page shell.
      pt={6}
    >
      {/* Chat overlay — the same conversation as the map app (chatStore is a
          singleton). Fixed below the 40px header so it stays put while the
          dashboard content scrolls. Desktop-only for now; the mobile bottom
          sheet is a later slice. */}
      <Box
        position="fixed"
        top="40px"
        bottom={0}
        left={0}
        right={zapMode ? 0 : undefined}
        zIndex={1100}
        display={{ base: "none", md: "flex" }}
        flexDir="column"
        pointerEvents="none"
      >
        <ChatPanel />
      </Box>
      {/* Adaptive header: a fixed condensed bar takes over once the in-page
          header (the sentinel below) scrolls behind the global nav. */}
      {dashboard && (
        <DashboardPinnedHeader
          dashboard={dashboard}
          isOwner={isOwner}
          pinned={pinned}
          contentLeftPx={contentLeftPx}
        />
      )}
      {/* The inset goes on a wrapper, not the Container: padding inside the
          Container's max width would narrow the report below the footer's. */}
      <Box {...contentInsetProps}>
        <Container maxW="1232px" pb={{ base: 8, md: 10 }}>
          <Flex direction="column" gap="12px">
            {/* While the condensed header is pinned it carries live copies of
              these controls, so the scrolled-away originals leave the tab
              order and accessibility tree — one live copy at a time. */}
            <Box aria-hidden={pinned} inert={pinned}>
              <DashboardBreadcrumb name={dashboard?.name} />
            </Box>

            {isLoading ? (
              <Flex align="center" gap={2} color="fg.muted" py={12}>
                <Spinner size="sm" /> {t("dashboards.detail.loading")}
              </Flex>
            ) : isError || !dashboard ? (
              <Text color="fg.error" py={12}>
                {t("dashboards.detail.error")}
              </Text>
            ) : (
              <>
                {/* The Figma page shell: a white header card with a 2px blue
                  accent and the graph-paper hero band, sized to its content
                  rather than the Figma frame's 200px so the page starts with
                  less dead space. Widgets float below it as their own cards
                  on the page's gray background
                  (per the grouped-insights design), so the shell wraps only
                  the header. */}
                <Flex
                  direction="column"
                  // The Figma header card stacks the title row and the weekly
                  // alerts strip 16px apart; a column gap costs nothing when
                  // the strip renders null.
                  gap="16px"
                  bgColor="white"
                  {...HERO_BAND_PROPS}
                  borderWidth="1px"
                  borderTopWidth="2px"
                  borderTopColor="#0049AA"
                  borderColor="rgba(19,22,25,0.1)"
                  borderRadius="8px"
                  px={{ base: 6, md: "46px" }}
                  pt={{ base: 5, md: "24px" }}
                  pb={{ base: 5, md: "24px" }}
                >
                  <Box ref={sentinelRef} aria-hidden={pinned} inert={pinned}>
                    <DashboardHeader dashboard={dashboard} isOwner={isOwner} />
                  </Box>
                  <WeeklyAlertsStrip dashboard={dashboard} isOwner={isOwner} />
                </Flex>

                {hasContent ? (
                  <DashboardWidgetsGrid dashboard={dashboard} />
                ) : (
                  <DashboardEmptyStateHero
                    dashboard={dashboard}
                    isOwner={isOwner}
                  />
                )}
              </>
            )}
          </Flex>
        </Container>
      </Box>
      {showFooterBand && dashboard && (
        // Full width, per the design: the footer reads as the page's own
        // ground, where the grey above is the gutter between panels. The band
        // runs behind the chat; its contents stay centered under the report.
        <Box
          flex="1"
          bg="white"
          mt={{ base: 0, md: "64px" }}
          pt={{ base: 8, md: "72px" }}
          pb={{ base: 8, md: "96px" }}
          {...contentInsetProps}
        >
          <Container maxW="1232px">
            <DashboardFooter dashboard={dashboard} />
          </Container>
        </Box>
      )}
    </Box>
  );
}
