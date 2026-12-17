import { Box } from "@chakra-ui/react";

import PageHeader from "@/app/components/PageHeader";
import { CATALOG_COLUMN_Z_INDEX } from "@/src/shared/lib/exploration-layout/exploration-layout";
import { useAuthGuard } from "@/app/hooks/useAuthGuard";
import { useSelectDashboardArea } from "@/app/hooks/useSelectDashboardArea";
import { useParams } from "@/src/shared/lib/router";
import { DashboardDetailPage } from "@/src/features/dashboards";
import { InsightsPanel } from "@/src/features/insights-history";

export default function DashboardDetailRoute() {
  const id = useParams<{ id: string }>()?.id;
  const isReady = useAuthGuard();
  useSelectDashboardArea();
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
