import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";

import { toaster } from "@/src/shared/ui/toaster";
import { useEnabledFlags } from "@/src/shared/lib/feature-flags";
import { useTranslation } from "@/src/shared/lib/i18n";
import { applyAnalysisTemplate } from "../api/dashboards";
import { dashboardKeys, invalidateAlertsSummaries } from "../api/query-keys";
import {
  offeredTemplateCards,
  templateErrorMessage,
  templateOffer,
  type AnalysisTemplateCard,
  type TemplateStatus,
} from "../lib/analysis-templates";
import type { Dashboard } from "../api/schemas";
import { useAnalysisTemplates } from "./dashboardQueries";
import { scrollToSectionWhenRendered } from "./scrollToSection";

/**
 * An analysis template card: applies the template (by registry name) with its
 * default arguments. The response carries the expanded dashboard, so it
 * replaces the cached detail directly — no refetch after a request that
 * already took tens of seconds.
 *
 * The follow-up — each warning (an optional widget left out) as a toast, the
 * scroll to the new section, or the failure toast — lives on the hook, not the
 * caller: the card that asked may be gone by then (the empty-state hero swaps
 * for the grid, or the Analyses pane closes).
 *
 * `source` marks this surface's requests, so it can find the ones it finished
 * (`useAppliedAnalysisTemplates`); every surface still sees them as pending.
 * `scrollToSection: false` leaves the page where it is, for a surface that
 * shows the outcome in place (the alerts menu).
 */
export function useApplyAnalysisTemplate(
  dashboardId: string,
  {
    source,
    scrollToSection = true,
  }: { source?: string; scrollToSection?: boolean } = {}
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: dashboardKeys.applyTemplate(dashboardId, source),
    mutationFn: (template: string) =>
      applyAnalysisTemplate(dashboardId, template),
    onSuccess: (result) => {
      queryClient.setQueryData(
        dashboardKeys.detail(dashboardId),
        result.dashboard
      );
      invalidateAlertsSummaries(queryClient);
      for (const warning of result.warnings) {
        toaster.create({
          title: t("dashboards.templates.warning"),
          description: warning,
          type: "warning",
          duration: 8000,
        });
      }
      if (scrollToSection) scrollToSectionWhenRendered(result.section_id);
    },
    onError: (error) => {
      const message = templateErrorMessage(error);
      toaster.create({
        title: t(message.titleKey),
        description: t(message.descriptionKey),
        type: "error",
        duration: 6000,
      });
    },
  });
}

/** The templates of the requests matching `mutationKey` (a prefix) in `status`. */
function useTemplateRequests(
  mutationKey: readonly unknown[],
  status: "pending" | "success"
): string[] {
  return useMutationState({
    filters: {
      mutationKey,
      status,
    },
    select: (mutation) => mutation.state.variables as string,
  });
}

/**
 * The templates being applied to this dashboard right now. Read from the
 * mutation cache rather than one hook instance's state, so every surface — the
 * cards in the footer and the Analyses pane, the alerts banner and the alerts
 * menu, including one mounted after the request started — holds inert while
 * any template request is in flight: two requests would make two sections.
 */
export function usePendingAnalysisTemplates(dashboardId: string): string[] {
  return useTemplateRequests(
    dashboardKeys.applyTemplates(dashboardId),
    "pending"
  );
}

/**
 * The templates `source` applied to this dashboard successfully. A finished
 * request stays in the mutation cache while the surface that sent it is
 * mounted, then for its gcTime: this says what that surface added on this
 * visit, not what the dashboard holds.
 */
export function useAppliedAnalysisTemplates(
  dashboardId: string,
  source: string
): string[] {
  return useTemplateRequests(
    dashboardKeys.applyTemplate(dashboardId, source),
    "success"
  );
}

/**
 * The template cards offered on `dashboard` (their `?ff=` flag on, the first
 * area one their data covers); all of them without a dashboard.
 */
export function useOfferedTemplateCards(
  dashboard: Dashboard | null
): AnalysisTemplateCard[] {
  const enabledFlags = useEnabledFlags();
  return offeredTemplateCards(enabledFlags, dashboard?.aois[0]);
}

/**
 * Whether a single add button outside the template cards (the alerts banner,
 * the alerts menu) offers `template` on this dashboard, and in which state;
 * undefined when it offers nothing. `wanted` is the caller's own gate (owner,
 * locked row); it and the template card's own rule (its flag, the areas its
 * data covers) are checked before the registry is fetched. A template
 * without a card is not offered.
 */
export function useTemplateOffer(
  dashboard: Dashboard,
  template: string,
  wanted: boolean
): TemplateStatus | undefined {
  const offered = useOfferedTemplateCards(dashboard);
  // The template uses the dashboard's first area; without one it would fail.
  const canAdd =
    wanted &&
    dashboard.aois.length > 0 &&
    offered.some((card) => card.name === template);
  const { data: templates } = useAnalysisTemplates(canAdd);
  const pendingTemplates = usePendingAnalysisTemplates(dashboard.id);
  return templateOffer(template, {
    canAdd,
    templateNames: templates?.map((entry) => entry.name),
    pendingTemplates,
  });
}
