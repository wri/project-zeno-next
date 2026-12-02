import { beforeEach, describe, expect, it, vi } from "vitest";

import { EMPTY_PROGRESS } from "../onboarding-progress";
import useOnboardingStore, {
  selectChecklistShown,
  selectReviewing,
  selectTourActive,
} from "../onboarding-store";
import { anchorTarget, type Tour } from "../tour";

const step = (id: string) => ({ id, title: id, body: null });
const tour = (onEnd?: (c: boolean) => void): Tour<unknown> => ({
  id: "test",
  version: 1,
  steps: [step("a"), step("b"), step("c")],
  onEnd,
});
const state = () => useOnboardingStore.getState();

beforeEach(() => {
  useOnboardingStore.setState({
    tour: null,
    stepIndex: 0,
    history: [],
    ahead: [],
    userSkips: 0,
    checklistExpanded: false,
    checklistOpenedFrom: null,
    progress: EMPTY_PROGRESS,
    hydrated: false,
    tourAbandoned: false,
  });
});

describe("onboarding store", () => {
  it("starts a tour at the first step", () => {
    state().startTour(tour());
    expect(state().tour?.id).toBe("test");
    expect(state().stepIndex).toBe(0);
  });

  it("refuses a step whose fallback the overlay can't show", () => {
    const anchors = {
      target: anchorTarget("create-dashboard-nudge"),
      fallback: anchorTarget("chat-panel"),
    };
    const bad = [
      { fallback: anchors.fallback },
      { ...anchors, focus: anchorTarget("chat-input") },
      { ...anchors, optional: true },
    ];
    for (const extra of bad)
      expect(() =>
        state().startTour({
          id: "test",
          version: 1,
          steps: [{ ...step("a"), ...extra }],
        })
      ).toThrow(/a fallback needs a target/);
    expect(state().tour).toBeNull();
    state().startTour({
      id: "test",
      version: 1,
      steps: [{ ...step("a"), ...anchors }],
    });
    expect(state().tour?.id).toBe("test");
  });

  it("runs a step's onEnter before showing it", () => {
    const onEnterA = vi.fn();
    const onEnterB = vi.fn();
    state().startTour({
      id: "t",
      version: 1,
      steps: [
        { ...step("a"), onEnter: onEnterA },
        { ...step("b"), onEnter: onEnterB },
      ],
    });
    expect(onEnterA).toHaveBeenCalledTimes(1);
    state().advance();
    expect(onEnterB).toHaveBeenCalledTimes(1);
  });

  it("goes back to the last step the user saw, not one skipped automatically", () => {
    state().startTour(tour());
    state().advance(true); // "a" passed over automatically
    state().advance(); // "b" shown, now on "c"
    expect(state().stepIndex).toBe(2);
    state().back();
    expect(state().stepIndex).toBe(1);
    state().back(); // nothing before "b" was shown
    expect(state().stepIndex).toBe(1);
  });

  describe("Back, and Next through the steps already seen", () => {
    /** Steps a to d, each counting its set-up runs and its returns. */
    function counted(extra: Record<string, object> = {}) {
      const entered: Record<string, number> = {};
      const revisited: Record<string, number> = {};
      const steps = ["a", "b", "c", "d"].map((id) => ({
        ...step(id),
        onEnter: () => void (entered[id] = (entered[id] ?? 0) + 1),
        onRevisit: () => void (revisited[id] = (revisited[id] ?? 0) + 1),
        ...extra[id],
      }));
      return { entered, revisited, tour: { id: "t", version: 1, steps } };
    }
    const at = () => state().tour?.steps[state().stepIndex]?.id;

    it("never runs a step's set-up again, back or forward", () => {
      const { entered, tour: t } = counted();
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      expect(at()).toBe("c");
      state().back();
      state().back();
      expect(at()).toBe("a");
      state().advance(false, 0);
      state().advance(false, 1);
      expect(at()).toBe("c");
      expect(entered).toEqual({ a: 1, b: 1, c: 1 });
      // Past the furthest step reached: set-up as usual.
      state().advance(false, 2);
      expect(entered).toEqual({ a: 1, b: 1, c: 1, d: 1 });
    });

    it("runs onRevisit on each return to a step already seen", () => {
      const { revisited, tour: t } = counted();
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      state().back(); // to b
      state().back(); // to a
      state().advance(false, 0); // b again
      state().advance(false, 1); // c, the furthest, again
      expect(revisited).toEqual({ b: 2, a: 1, c: 1 });
    });

    it("opens steps before the furthest one in review, and the furthest as it was", () => {
      const { tour: t } = counted();
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      expect(selectReviewing(state())).toBe(false);
      state().back();
      expect([at(), selectReviewing(state())]).toEqual(["b", true]);
      state().back();
      expect([at(), selectReviewing(state())]).toEqual(["a", true]);
      state().advance(false, 0);
      expect([at(), selectReviewing(state())]).toEqual(["b", true]);
      state().advance(false, 1);
      expect([at(), selectReviewing(state())]).toEqual(["c", false]);
    });

    it("goes forward only to steps that were shown, passing nothing over again", () => {
      const { tour: t } = counted({ b: { skipIf: () => true } });
      state().startTour(t);
      state().advance(false, 0); // b passed over: c
      state().advance(false, 2); // d
      expect(state().history).toEqual([0, 2]);
      state().back();
      state().back();
      expect(at()).toBe("a");
      state().advance(false, 0);
      expect([at(), state().passedOver]).toEqual(["c", []]);
      state().advance(false, 2);
      expect(at()).toBe("d");
    });

    it("opens a step in review even if it would now be passed over", () => {
      let gone = false;
      const { tour: t } = counted({ b: { skipIf: () => gone } });
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      gone = true;
      state().back();
      expect(at()).toBe("b");
      // A step opened again is seen: moving on from it passes nothing over.
      state().advance(true, 1);
      expect([at(), state().passedOver]).toEqual(["c", []]);
    });

    it("ignores Skip step on a step opened in review", () => {
      const onSkip = vi.fn();
      const { tour: t } = counted({ b: { onSkip } });
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      state().back();
      state().skipStep(1);
      expect(onSkip).not.toHaveBeenCalled();
      expect([at(), state().userSkips]).toEqual(["b", 0]);
    });

    it("ignores a late move from a step Back has left", () => {
      const { tour: t } = counted();
      state().startTour(t);
      state().advance(false, 0);
      state().advance(false, 1);
      state().back();
      // The furthest step's own timer, after the user went Back.
      state().advance(false, 2);
      expect(at()).toBe("b");
    });

    it("starts over, and ends, with nothing ahead", () => {
      const { tour: t } = counted();
      state().startTour(t);
      state().advance(false, 0);
      state().back();
      expect(state().ahead).toEqual([1]);
      state().endTour(false);
      expect(state().ahead).toEqual([]);
      state().startTour(t);
      state().advance(false, 0);
      state().back();
      state().abandonTour();
      expect(state().ahead).toEqual([]);
      state().startTour(t);
      expect(state().ahead).toEqual([]);
    });
  });

  it("finishes the tour when advancing past the last step", () => {
    const onEnd = vi.fn();
    state().startTour(tour(onEnd));
    state().advance();
    state().advance();
    state().advance();
    expect(state().tour).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(true);
  });

  it("ignores navigation when no tour is running", () => {
    state().advance();
    state().back();
    expect(state().stepIndex).toBe(0);
  });

  it("clears the tour and calls onEnd with the completion flag", () => {
    const onEnd = vi.fn();
    state().startTour(tour(onEnd));
    state().endTour(false);
    expect(state().tour).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(false);
  });

  it("merges checklist items without duplicates", () => {
    state().markChecklistDone(["alerts", "compare"], "detected");
    state().markChecklistDone(["compare", "own-area"], "detected");
    expect(state().progress.checklistDone).toEqual([
      "alerts",
      "compare",
      "own-area",
    ]);
  });

  it("leaves progress untouched when nothing new is done", () => {
    state().markChecklistDone(["alerts"], "detected");
    const before = state().progress;
    state().markChecklistDone(["alerts"], "manual");
    expect(state().progress).toBe(before);
    expect(state().lastTickedBy).toBe("detected");
  });

  it("remembers how the latest tick was made, with the tick", () => {
    const listener = vi.fn();
    const unsubscribe = useOnboardingStore.subscribe(listener);
    state().markChecklistDone(["dashboard-pdf"], "manual");
    unsubscribe();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(state().lastTickedBy).toBe("manual");
  });

  it("records the outcome, ticking nothing, in one update", () => {
    const listener = vi.fn();
    const unsubscribe = useOnboardingStore.subscribe(listener);
    state().recordTourOutcome("completed");
    unsubscribe();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(state().progress).toEqual({
      tourOutcome: "completed",
      checklistDone: [],
      checklistDismissed: false,
    });
  });

  it("brings back a hidden checklist when the tour ends, skipped or not", () => {
    for (const outcome of ["completed", "skipped"] as const) {
      state().dismissChecklist();
      state().recordTourOutcome(outcome);
      expect(state().progress.checklistDismissed).toBe(false);
    }
  });

  it("dismisses the checklist", () => {
    state().dismissChecklist();
    expect(state().progress.checklistDismissed).toBe(true);
  });

  describe("the checklist panel", () => {
    it("starts closed", () => {
      expect(useOnboardingStore.getInitialState()).toMatchObject({
        checklistExpanded: false,
        checklistOpenedFrom: null,
      });
    });

    it("opens with what opened it, and closes", () => {
      state().openChecklist("header");
      expect(state()).toMatchObject({
        checklistExpanded: true,
        checklistOpenedFrom: "header",
      });
      state().closeChecklist();
      expect(state().checklistExpanded).toBe(false);
      state().openChecklist("tour_end");
      expect(state().checklistOpenedFrom).toBe("tour_end");
    });

    it("closes when a tour starts, and stays closed when it ends", () => {
      state().openChecklist("header");
      state().startTour(tour());
      expect(state().checklistExpanded).toBe(false);
      state().endTour(false);
      expect(state().checklistExpanded).toBe(false);
    });
  });

  describe("selectChecklistShown", () => {
    const loaded = (over: Partial<typeof EMPTY_PROGRESS> = {}) =>
      state().hydrate({ ...EMPTY_PROGRESS, tourOutcome: "skipped", ...over });

    it("shows once stored progress has a tour outcome", () => {
      expect(selectChecklistShown(state())).toBe(false); // not loaded yet
      state().hydrate(EMPTY_PROGRESS);
      expect(selectChecklistShown(state())).toBe(false); // no tour yet
      loaded();
      expect(selectChecklistShown(state())).toBe(true);
    });

    it("hides while a tour runs", () => {
      loaded();
      state().startTour(tour());
      expect(selectChecklistShown(state())).toBe(false);
      state().endTour(false);
      expect(selectChecklistShown(state())).toBe(true);
    });

    it("hides once the user hid the checklist", () => {
      loaded({ checklistDismissed: true });
      expect(selectChecklistShown(state())).toBe(false);
    });
  });

  it("ignores a move made from a step the tour has already left", () => {
    state().startTour(tour());
    state().advance(true, 0);
    // A late timer, a second click, or StrictMode's second effect run.
    state().advance(true, 0);
    state().advance(false, 0);
    expect(state().stepIndex).toBe(1);
    state().advance(false, 1);
    expect(state().stepIndex).toBe(2);
  });

  it("passes over steps whose skipIf holds, without showing them", () => {
    const onEnterB = vi.fn();
    state().startTour({
      id: "t",
      version: 1,
      steps: [
        step("a"),
        { ...step("b"), onEnter: onEnterB, skipIf: () => true },
        step("c"),
      ],
    });
    state().advance(false, 0);
    expect(state().stepIndex).toBe(2);
    // Set-up still runs: skipIf may depend on it.
    expect(onEnterB).toHaveBeenCalledTimes(1);
    state().back();
    expect(state().stepIndex).toBe(0);
  });

  it("passes over a wait on the app that is already done", () => {
    state().startTour({
      id: "t",
      version: 1,
      steps: [
        step("a"),
        { ...step("wait"), waitFor: () => true, waitsOnApp: true },
        step("c"),
      ],
    });
    state().advance();
    expect(state().stepIndex).toBe(2);
  });

  it("shows a done wait that asks to be read (autoAdvance false)", () => {
    state().startTour({
      id: "t",
      version: 1,
      steps: [
        step("a"),
        {
          ...step("read"),
          waitFor: () => true,
          waitsOnApp: true,
          autoAdvance: false,
        },
      ],
    });
    state().advance();
    expect(state().stepIndex).toBe(1);
  });

  it("finishes when every step left is passed over", () => {
    const onEnd = vi.fn();
    state().startTour({
      id: "t",
      version: 1,
      steps: [step("a"), { ...step("b"), skipIf: () => true }],
      onEnd,
    });
    state().advance();
    expect(state().tour).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(true);
  });

  it("runs the step's onSkip when the user skips it, then moves on", () => {
    const onSkip = vi.fn();
    state().startTour({
      id: "t",
      version: 1,
      steps: [{ ...step("a"), onSkip }, step("b")],
    });
    state().skipStep(0);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(state().stepIndex).toBe(1);
    // The user saw the skipped step: Back returns to it.
    expect(state().history).toEqual([0]);
    state().skipStep(0);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  describe("passedOver: the steps the next step says were skipped", () => {
    it("lists steps passed over at entry, with their notes read then", () => {
      let reason = "no area";
      state().startTour({
        id: "t",
        version: 1,
        steps: [
          step("a"),
          { ...step("b"), skipIf: () => true, skipNote: () => reason },
          { ...step("c"), skipIf: () => true },
          // Its set-up changes what b's note would say now.
          { ...step("d"), onEnter: () => (reason = "changed") },
        ],
      });
      state().advance(false, 0);
      expect(state().stepIndex).toBe(3);
      expect(state().passedOver).toEqual([
        { stepId: "b", note: "no area" },
        { stepId: "c", note: null },
      ]);
    });

    it("lists a step the overlay passed over, before the ones after it", () => {
      state().startTour({
        id: "t",
        version: 1,
        steps: [
          { ...step("a"), skipNote: "chart did not load" },
          { ...step("b"), skipIf: () => true, skipNote: "no chart" },
          step("c"),
        ],
      });
      state().advance(true, 0);
      expect(state().passedOver).toEqual([
        { stepId: "a", note: "chart did not load" },
        { stepId: "b", note: "no chart" },
      ]);
    });

    it("leaves out the step the user skipped: they know", () => {
      state().startTour({
        id: "t",
        version: 1,
        steps: [
          { ...step("a"), skipNote: "never said" },
          { ...step("b"), skipIf: () => true },
          step("c"),
        ],
      });
      state().skipStep(0);
      expect(state().passedOver.map((p) => p.stepId)).toEqual(["b"]);
    });

    it("is empty after a plain Next, after Back and once the tour ends", () => {
      state().startTour({
        id: "t",
        version: 1,
        steps: [step("a"), { ...step("b"), skipIf: () => true }, step("c")],
      });
      state().advance(false, 0);
      expect(state().passedOver).toHaveLength(1);
      state().back();
      expect(state().passedOver).toEqual([]);
      state().advance(false, 0);
      state().endTour(false);
      expect(state().passedOver).toEqual([]);

      state().startTour(tour());
      state().advance(false, 0);
      expect(state().passedOver).toEqual([]);
    });
  });

  it("keeps a step docked until the tour moves, then opens the next in full", () => {
    state().setDocked(true);
    expect(state().docked).toBe(false); // no tour, nothing to dock
    state().startTour(tour());
    state().setDocked(true);
    expect(state().docked).toBe(true);
    state().advance(false, 0);
    expect(state().docked).toBe(false);
    state().setDocked(true);
    state().back();
    expect(state().docked).toBe(false);
    state().setDocked(true);
    state().endTour(false);
    expect(state().docked).toBe(false);
  });

  it("abandons a tour without an outcome", () => {
    const onEnd = vi.fn();
    state().startTour(tour(onEnd));
    state().advance();
    state().abandonTour();
    expect(state().tour).toBeNull();
    expect(state().stepIndex).toBe(0);
    expect(onEnd).not.toHaveBeenCalled();
    expect(state().progress).toEqual(EMPTY_PROGRESS);
    expect(state().tourAbandoned).toBe(true);
    expect(selectTourActive(state())).toBe(false);
  });

  it("only marks a tour abandoned when one was running", () => {
    state().abandonTour();
    expect(state().tourAbandoned).toBe(false);
  });

  it("is active from a tour's start until it ends, finished or not", () => {
    expect(selectTourActive(state())).toBe(false);
    state().startTour(tour());
    expect(selectTourActive(state())).toBe(true);
    state().endTour(false);
    expect(selectTourActive(state())).toBe(false);
    state().startTour(tour());
    state().advance();
    state().advance();
    state().advance();
    expect(selectTourActive(state())).toBe(false);
  });
});
