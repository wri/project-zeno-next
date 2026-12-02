/**
 * Tour telemetry as a pure function of two onboarding-store states: the
 * events one store change implies. The ui hook (`useTourTelemetry`) feeds it
 * every change and sends the result to the dataLayer. Its only reads outside
 * the two states are the injected `anchorShown` and the step definitions.
 */
import type { OnboardingTourEvent } from "@/src/shared/lib/analytics/track-event";
import type { TourAnchorId } from "@/src/shared/lib/tour-anchors";

import type { OnboardingState } from "../model/onboarding-store";
import type { Tour, TourStep } from "../model/tour";
import { litAnchor } from "./target-state";

/** The store fields telemetry reads. */
export type TourTelemetryState = Pick<
  OnboardingState,
  | "tour"
  | "stepIndex"
  | "history"
  | "ahead"
  | "lastTourEnd"
  | "userSkips"
  | "progress"
  | "hydrated"
  | "lastTickedBy"
  | "docked"
  | "checklistExpanded"
  | "checklistOpenedFrom"
>;

export interface TourTelemetryProbe {
  /** A visible element carries this anchor now. */
  readonly anchorShown: (id: TourAnchorId) => boolean;
  /** How long the current (or just left) step has been the current one, ms. */
  readonly msOnStep: number;
}

type TourEndOutcome = Extract<
  OnboardingTourEvent,
  { event: "tour_ended" }
>["outcome"];

/** The user pressed Skip step: the store counts it before the move. */
export const userSkipped = (
  prev: TourTelemetryState,
  next: TourTelemetryState
): boolean => next.userSkips !== prev.userSkips;

/**
 * The step left by a forward move was passed over by the tour (not done, not
 * skipped by the user): the store keeps such steps out of `history`.
 */
export const leftStepPassedOver = (
  prev: TourTelemetryState,
  next: TourTelemetryState
): boolean => next.history.length === prev.history.length;

/** How the tour that just closed ended. */
export function endOutcome(next: TourTelemetryState): TourEndOutcome {
  // Replaced by another tour, or ended without a recorded end: no outcome.
  if (next.tour !== null) return "abandoned";
  return next.lastTourEnd ?? "abandoned";
}

/**
 * The anchor a step left without: its target, or else the inner anchor it
 * points at (`focus`). One per step: with the target gone, its inside is too.
 * A step with a fallback misses nothing while either shows (its target is
 * often not there yet); with neither, the fallback is reported, as the one
 * meant to be there all along.
 */
function missingAnchor(
  step: TourStep<unknown>,
  probe: TourTelemetryProbe
): TourAnchorId | null {
  const { target, fallback, focus } = step;
  if (fallback && target) {
    const lit = litAnchor({
      target: probe.anchorShown(target.id),
      fallback: probe.anchorShown(fallback.id),
    });
    return lit ? null : fallback.id;
  }
  if (target?.kind === "selector" && !probe.anchorShown(target.id))
    return target.id;
  if (focus?.kind === "selector" && !probe.anchorShown(focus.id))
    return focus.id;
  return null;
}

/** Steps `from` to `to` (exclusive), each passed over without being shown. */
function passedOver(
  tour: Tour<unknown>,
  from: number,
  to: number
): OnboardingTourEvent[] {
  const events: OnboardingTourEvent[] = [];
  for (let i = from; i < Math.min(to, tour.steps.length); i++)
    events.push({
      event: "tour_step_skipped",
      tour_id: tour.id,
      step_id: tour.steps[i].id,
      step_number: i + 1,
      skipped_by: "tour",
      ms_on_step: 0,
    });
  return events;
}

/**
 * Checklist items ticked by this change. Loading stored progress is not a
 * tick: those were reported when they happened.
 */
function checklistTicks(
  prev: TourTelemetryState,
  next: TourTelemetryState
): OnboardingTourEvent[] {
  if (
    !prev.hydrated ||
    next.progress.checklistDone === prev.progress.checklistDone
  )
    return [];
  const before = new Set(prev.progress.checklistDone);
  return next.progress.checklistDone
    .filter((id) => !before.has(id))
    .map((id) => ({
      event: "checklist_item_done",
      item_id: id,
      ticked_by: next.lastTickedBy ?? "detected",
    }));
}

/** The checklist panel opened with this change, and what opened it. */
function checklistOpened(
  prev: TourTelemetryState,
  next: TourTelemetryState
): OnboardingTourEvent[] {
  if (prev.checklistExpanded || !next.checklistExpanded) return [];
  return next.checklistOpenedFrom
    ? [{ event: "checklist_opened", source: next.checklistOpenedFrom }]
    : [];
}

/**
 * The telemetry events for one store change, in the order they happened.
 * One store change can pass over several steps (and `startTour` or the last
 * `advance` can end the tour too): each step passed over gets its own
 * `tour_step_skipped`, so a funnel shows the steps users never see.
 */
export function tourTelemetryEvents(
  prev: TourTelemetryState,
  next: TourTelemetryState,
  probe: TourTelemetryProbe
): OnboardingTourEvent[] {
  const events: OnboardingTourEvent[] = [
    ...checklistTicks(prev, next),
    ...checklistOpened(prev, next),
  ];

  // Skip step: its own store change, made while the step is still current.
  const current = next.tour?.steps[next.stepIndex];
  if (next.tour && current && userSkipped(prev, next))
    events.push({
      event: "tour_step_skipped",
      tour_id: next.tour.id,
      step_id: current.id,
      step_number: next.stepIndex + 1,
      skipped_by: "user",
      ms_on_step: probe.msOnStep,
    });

  const tourChanged = prev.tour !== next.tour;
  if (!tourChanged && prev.stepIndex === next.stepIndex) return events;

  // A step opened in review was left (its target can be gone because the
  // tour moved on: the chat question takes the hand-run chart off).
  const leftInReview = prev.ahead.length > 0;
  // Back, or Next from a step in review: to a step already shown in this
  // run, with nothing set up or passed over on the way.
  const revisit =
    !tourChanged && (next.stepIndex < prev.stepIndex || leftInReview);
  const left = prev.tour?.steps[prev.stepIndex];
  if (prev.tour && left) {
    // A docked step's target can go by the user's own click (a panel closed
    // with its X): that is no anchor missing.
    const missing =
      prev.docked || leftInReview ? null : missingAnchor(left, probe);
    if (missing)
      events.push({
        event: "tour_target_missing",
        tour_id: prev.tour.id,
        step_id: left.id,
        anchor_id: missing,
        optional: !!left.optional,
        ms_on_step: probe.msOnStep,
      });
    const forward = !tourChanged && !revisit;
    if (forward && leftStepPassedOver(prev, next))
      events.push({
        event: "tour_step_skipped",
        tour_id: prev.tour.id,
        step_id: left.id,
        step_number: prev.stepIndex + 1,
        skipped_by: "tour",
        ms_on_step: probe.msOnStep,
      });
    if (forward)
      events.push(...passedOver(prev.tour, prev.stepIndex + 1, next.stepIndex));
  }

  if (prev.tour && tourChanged) {
    // The furthest step reached, also when the user had gone Back from it.
    // A tour run to the end stops past its last step: report that one.
    const furthest = prev.ahead[0] ?? prev.stepIndex;
    const at = Math.min(furthest, prev.tour.steps.length - 1);
    events.push({
      event: "tour_ended",
      tour_id: prev.tour.id,
      tour_version: prev.tour.version,
      outcome: endOutcome(next),
      step_id: prev.tour.steps[at]?.id ?? "none",
      step_number: at + 1,
      step_count: prev.tour.steps.length,
    });
  }

  if (next.tour && tourChanged) {
    events.push({
      event: "tour_started",
      tour_id: next.tour.id,
      tour_version: next.tour.version,
      step_count: next.tour.steps.length,
      first_visit: next.progress.tourOutcome === null,
    });
    events.push(...passedOver(next.tour, 0, next.stepIndex));
  }

  if (next.tour && current)
    events.push({
      event: "tour_step_viewed",
      tour_id: next.tour.id,
      step_id: current.id,
      step_number: next.stepIndex + 1,
      step_count: next.tour.steps.length,
      revisit,
    });
  return events;
}
