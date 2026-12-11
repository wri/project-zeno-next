import { firstRunTourStarts, useIsTourActive } from "@/src/features/onboarding";

/**
 * What a first visit to the map brings up, in order: the guided tour, then
 * What's new; the profile ask waits while the tour runs. The chat layout owns
 * this order, so What's new and the profile ask know nothing of the tour.
 *
 * - `holdWhatsNew`, for each of the layout's `PageHeader`s: What's new does
 *   not open by itself on a visit that runs the tour, whose steps it would
 *   cover. It is the tour's own start rule, asked as the panel mounts, so the
 *   end of the tour does not open the panel either: a later visit does.
 * - `profileAskWaits`, true while the tour runs: the layout mounts
 *   `ProfileAskTrigger` only when it is false. The card or banner would land
 *   under the spotlight, so answers meanwhile are neither counted nor asked
 *   at, and the ask comes at the first answer after the tour.
 */
export function useFirstVisitOrder() {
  const tourActive = useIsTourActive();
  return { holdWhatsNew: firstRunTourStarts, profileAskWaits: tourActive };
}
