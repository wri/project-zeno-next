import { useQueryClient } from "@tanstack/react-query";

import { toaster } from "@/src/shared/ui/toaster";
import { i18n, type MessageKey } from "@/src/shared/lib/i18n";
import { deleteSection, updateSection } from "../api/dashboards";
import { invalidateAlertsSummaries } from "../hooks/useDashboardAlertsSummary";
import { withSectionRemoved } from "../model/dashboard-sections";
import { useOptimisticDashboardMutation } from "./dashboardQueries";

// Worded when it fires, in the language on show then.
const toastError = (title: MessageKey) => (error: Error) =>
  toaster.create({
    title: i18n.t(title),
    description: error.message || i18n.t("dashboards.tryAgain"),
    type: "error",
    duration: 4000,
  });

/** Retitles a section, optimistically; a failure rolls back and toasts. */
export function useRenameSection(dashboardId: string) {
  return useOptimisticDashboardMutation(
    dashboardId,
    ({ sectionId, title }: { sectionId: string; title: string }) =>
      updateSection(dashboardId, sectionId, { title }),
    (dashboard, { sectionId, title }) => ({
      ...dashboard,
      sections: dashboard.sections.map((s) =>
        s.id === sectionId ? { ...s, title } : s
      ),
    }),
    { onError: toastError("dashboards.section.renameFailed") }
  );
}

/**
 * Deletes a section, optimistically (`withSectionRemoved`: with
 * `deleteWidgets` its widgets go too, without they drop to the top level).
 * The toast sits on the mutation: deleting the dashboard's last section can
 * swap the grid for the empty-state hero before a failure comes back.
 */
export function useDeleteSection(dashboardId: string) {
  const queryClient = useQueryClient();

  return useOptimisticDashboardMutation(
    dashboardId,
    ({
      sectionId,
      deleteWidgets,
    }: {
      sectionId: string;
      deleteWidgets: boolean;
    }) => deleteSection(dashboardId, sectionId, deleteWidgets),
    (dashboard, { sectionId, deleteWidgets }) =>
      withSectionRemoved(dashboard, sectionId, deleteWidgets),
    {
      onError: toastError("dashboards.section.deleteFailed"),
      onSuccess: ({ deleteWidgets }) => {
        if (deleteWidgets) invalidateAlertsSummaries(queryClient);
      },
    }
  );
}
