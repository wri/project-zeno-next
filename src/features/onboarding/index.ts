/**
 * Public API of the `onboarding` feature (FSD slice): the first-run guided
 * tour ("by hand, then by chat").
 *
 * Runs in the English UI only (the copy is not translated yet); `?tour`
 * starts it.
 * Tour targets are marked with `@/src/shared/lib/tour-anchors`.
 * The slice reaches app stores, app constants and other features only
 * through `api/app-adapter.ts` (checked by
 * `tests/architecture/onboarding-seam.test.ts`).
 */
export { OnboardingTour } from "./ui/OnboardingTour";
export { useIsTourActive } from "./ui/use-is-tour-active";
export { isTourLocale, startTourHref } from "./model/tour-entry";
export { firstRunTourStarts } from "./ui/first-run-start";
export { TAKE_THE_TOUR_LABEL } from "./ui/tour-entry";
