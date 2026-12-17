/**
 * Temporary allow-list of today's FSD violations (ADR 0012). Data only.
 *
 * Every entry is a violation that exists on `develop` and is removed by a later
 * step of the FSD migration (epic PZB-1698). The tests fail both on a violation
 * missing from this list (the migration added one) and on an entry that no
 * longer fires (delete it), so the list can only shrink. It is empty at the end
 * of the migration; PZB-1713 deletes this file.
 */
import type { CycleAllow, EdgeAllow } from "./fsd-check";

export const EDGE_ALLOWLIST: EdgeAllow[] = [];

/** File-level import cycles (strongly connected components), by exact members. */
export const FILE_CYCLE_ALLOWLIST: CycleAllow[] = [
  {
    // TODO(fsd) PZB-1712: ChatPanel ↔ dashboards cycle; the dashboard screens
    // move out of F/dashboards into pages. DashboardFireAlertsWidget joins it
    // as DashboardAlertsWidget does: the grid renders it, and it renders
    // DashboardWidgetCard and DashboardWidgetDocument.
    ticket: "PZB-1712",
    members: [
      "app/ChatPanel.tsx",
      "app/ChatPanelCompact.tsx",
      "app/ChatPanelFullSize.tsx",
      "app/components/ChatMessages.tsx",
      "app/components/DashboardChatCard.tsx",
      "app/components/MessageBubble.tsx",
      "app/components/WidgetMessage.tsx",
      "src/features/dashboards/index.ts",
      "src/features/dashboards/ui/DashboardAlertsWidget.tsx",
      "src/features/dashboards/ui/DashboardDetailPage.tsx",
      "src/features/dashboards/ui/DashboardFireAlertsWidget.tsx",
      "src/features/dashboards/ui/DashboardInsightModule.tsx",
      "src/features/dashboards/ui/DashboardReportPage.tsx",
      "src/features/dashboards/ui/DashboardWidgetBody.tsx",
      "src/features/dashboards/ui/DashboardWidgetCard.tsx",
      "src/features/dashboards/ui/DashboardWidgetDocument.tsx",
      "src/features/dashboards/ui/DashboardWidgetsGrid.tsx",
    ],
  },
  {
    // TODO(fsd) PZB-1708: chatStore ↔ mapStore cycle; layerManagerSlice's lazy
    // import of chatStore is reversed (Split S3). imageryLayers and
    // sentinel2Captures join it only through showImagery and mapStore.
    ticket: "PZB-1708",
    members: [
      "app/store/chat-tools/imageryLayers.ts",
      "app/store/chat-tools/pickAoi.ts",
      "app/store/chat-tools/pickDataset.ts",
      "app/store/chat-tools/pullData.ts",
      "app/store/chat-tools/showBoundaryLayer.ts",
      "app/store/chat-tools/showImagery.ts",
      "app/store/chatStore.ts",
      "app/store/layerManagerSlice.ts",
      "app/store/mapStore.ts",
      "app/store/sentinel2Captures.ts",
      "app/utils/messageContext.ts",
    ],
  },
];

/** Slice-level cycles (between `src/<layer>/<slice>` nodes). None today. */
export const SLICE_CYCLE_ALLOWLIST: CycleAllow[] = [];
