import useChatStore from "@/app/store/chatStore";
import { isFeatureEnabled } from "@/src/shared/lib/feature-flags";

import { readProgress } from "../lib/progress-storage";
import useOnboardingStore from "../model/onboarding-store";
import { ONBOARDING_FEATURE_FLAG, shouldStartTour } from "../model/tour-entry";

/**
 * The chat layout's `md` breakpoint, where `OnboardingTour` mounts: the
 * mobile layout below it has no tour.
 */
const DESKTOP_QUERY = "(min-width: 48rem)";

/** The page a decision is made for. */
export interface TourStartPage {
  readonly pathname: string;
  readonly params: URLSearchParams;
}

const currentPage = (): TourStartPage => ({
  pathname: window.location.pathname,
  params: new URLSearchParams(window.location.search),
});

/**
 * Whether the first-run tour starts on this page: by itself on a first visit,
 * or from the "Take the tour" link (`shouldStartTour`), with the flag on and
 * the desktop layout. The one rule for the tour's own start and for what
 * must not open over it (What's new), so the two can't disagree.
 *
 * Reads the window, storage and app stores: call it in an effect or a
 * handler, never while rendering. Right on the first effect run of a page:
 * before the tour has loaded progress, it reads progress from storage.
 */
export function firstRunTourStarts(page = currentPage()): boolean {
  if (!isFeatureEnabled(page.params, ONBOARDING_FEATURE_FLAG)) return false;
  if (!window.matchMedia(DESKTOP_QUERY).matches) return false;
  const onboarding = useOnboardingStore.getState();
  const progress = onboarding.hydrated
    ? onboarding.progress
    : readProgress(window.localStorage);
  return shouldStartTour({
    pathname: page.pathname,
    params: page.params,
    firstVisit: progress.tourOutcome === null,
    conversationStarted: useChatStore.getState().currentThreadId !== null,
    tourAbandoned: onboarding.tourAbandoned,
  });
}
