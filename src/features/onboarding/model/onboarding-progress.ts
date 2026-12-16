/**
 * What we remember about a user's onboarding between visits. Kept tiny; a
 * future tour re-shows itself by raising `FIRST_RUN_TOUR_VERSION`.
 */

export type TourOutcome = "completed" | "skipped";

/**
 * The first-run tour version a stored outcome belongs to. Raise it to show
 * the tour again to everyone who finished or skipped an older one.
 */
export const FIRST_RUN_TOUR_VERSION = 2;

export interface OnboardingProgress {
  /** Outcome of the first-run tour; null until it has run once. */
  readonly tourOutcome: TourOutcome | null;
}

export const EMPTY_PROGRESS: OnboardingProgress = {
  tourOutcome: null,
};
