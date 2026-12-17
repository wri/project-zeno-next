import { Box } from "@chakra-ui/react";

import PageHeader from "@/app/components/PageHeader";
import { CATALOG_COLUMN_Z_INDEX } from "@/src/shared/lib/exploration-layout/exploration-layout";
import { useAuthGuard } from "@/app/hooks/useAuthGuard";
import { useParams } from "@/src/shared/lib/router";
import {
  DashboardDetailPage,
  addSection,
  addWidget,
  applyAnalysisTemplate,
  dashboardKeys,
  deleteSection,
  deleteWidget,
  renameDashboard,
  updateSection,
  updateWidget,
} from "@/src/features/dashboards";
import { InsightsPanel } from "@/src/features/insights-history";
import { setZapDashboardPort } from "@/src/features/zap";

// Zap edits the dashboard through this port, set here (app layer) so the zap
// and dashboards features never import each other.
setZapDashboardPort({
  addSection,
  addWidget,
  applyAnalysisTemplate,
  dashboardKeys,
  deleteSection,
  deleteWidget,
  renameDashboard,
  updateSection,
  updateWidget,
});

export default function DashboardDetailRoute() {
  const id = useParams<{ id: string }>()?.id;
  const isReady = useAuthGuard();
  if (!isReady) return null;

  return (
    <>
      <PageHeader />
      {/* Keyed so switching dashboards starts from fresh state. */}
      <DashboardDetailPage key={id} />
      {/* Analyses pane overlay — opened from the chat input's "Analyses"
          button (sidebarStore). Mounted here (app layer) so the dashboards
          feature never imports the insights-history feature. Its own fixed,
          positioned box below the 40px header gives the pane's absolute
          positioning the same anchor it has on the map; z-index sits just
          under the chat overlay (1100) so the chat stays on top. */}
      <Box
        position="fixed"
        top="40px"
        bottom={0}
        left={0}
        zIndex={CATALOG_COLUMN_Z_INDEX}
        display={{ base: "none", md: "flex" }}
        flexDir="column"
        pointerEvents="none"
      >
        <InsightsPanel />
      </Box>
    </>
  );
}
