import { beforeEach, describe, expect, it } from "vitest";

import type { OnboardingTourEvent } from "@/src/shared/lib/analytics/track-event";
import type { TourAnchorId } from "@/src/shared/lib/tour-anchors";

import { EMPTY_PROGRESS } from "../../model/onboarding-progress";
import useOnboardingStore from "../../model/onboarding-store";
import { anchorTarget, type Tour, type TourStep } from "../../model/tour";
import {
  tourTelemetryEvents,
  type TourTelemetryState,
} from "../tour-telemetry";

const step = (
  id: string,
  extra: Partial<TourStep<unknown>> = {}
): TourStep<unknown> => ({ id, title: id, body: null, ...extra });

const TOUR: Tour<unknown> = {
  id: "first-run",
  version: 3,
  steps: [
    step("welcome"),
    step("open-catalog", { target: anchorTarget("datasets-button") }),
    step("card", { target: anchorTarget("insight-workspace"), optional: true }),
    step("map", { target: anchorTarget("chat-panel") }),
  ],
};

const state = (over: Partial<TourTelemetryState> = {}): TourTelemetryState => ({
  tour: TOUR,
  stepIndex: 0,
  history: [],
  ahead: [],
  lastTourEnd: null,
  userSkips: 0,
  progress: EMPTY_PROGRESS,
  hydrated: true,
  lastTickedBy: null,
  docked: false,
  checklistExpanded: false,
  checklistOpenedFrom: null,
  ...over,
});

let hidden: ReadonlySet<TourAnchorId> = new Set();
const events = (prev: TourTelemetryState, next: TourTelemetryState) =>
  tourTelemetryEvents(prev, next, {
    anchorShown: (id) => !hidden.has(id),
    msOnStep: 1200,
  });
const names = (list: OnboardingTourEvent[]) => list.map((e) => e.event);
const skips = (list: OnboardingTourEvent[]) =>
  list.flatMap((e) =>
    e.event === "tour_step_skipped" ? [`${e.step_id}:${e.skipped_by}`] : []
  );

beforeEach(() => {
  hidden = new Set();
});

describe("tourTelemetryEvents", () => {
  it("reports a start and the first step", () => {
    expect(events(state({ tour: null }), state())).toEqual([
      {
        event: "tour_started",
        tour_id: "first-run",
        tour_version: 3,
        step_count: 4,
        first_visit: true,
      },
      {
        event: "tour_step_viewed",
        tour_id: "first-run",
        step_id: "welcome",
        step_number: 1,
        step_count: 4,
        revisit: false,
      },
    ]);
  });

  it("marks a replay of the tour as not a first visit", () => {
    const progress = { ...EMPTY_PROGRESS, tourOutcome: "skipped" as const };
    const [started] = events(state({ tour: null }), state({ progress }));
    expect(started).toMatchObject({ first_visit: false });
  });

  it("sends nothing when the tour, step and skips are unchanged", () => {
    expect(events(state(), state({ progress: EMPTY_PROGRESS }))).toEqual([]);
  });

  it("reports only the next step after Next", () => {
    const list = events(state(), state({ stepIndex: 1, history: [0] }));
    expect(list).toEqual([
      expect.objectContaining({
        event: "tour_step_viewed",
        step_id: "open-catalog",
        step_number: 2,
        revisit: false,
      }),
    ]);
  });

  it("reports Skip step on the step the user skipped, before the move", () => {
    const current = state({ stepIndex: 1, history: [0] });
    const counted = state({ stepIndex: 1, history: [0], userSkips: 1 });
    expect(events(current, counted)).toEqual([
      {
        event: "tour_step_skipped",
        tour_id: "first-run",
        step_id: "open-catalog",
        step_number: 2,
        skipped_by: "user",
        ms_on_step: 1200,
      },
    ]);
    // The move that follows lands the step in history: no second skip.
    const moved = state({ stepIndex: 2, history: [0, 1], userSkips: 1 });
    expect(names(events(counted, moved))).toEqual(["tour_step_viewed"]);
  });

  it("counts a step left out of history as skipped by the tour", () => {
    const list = events(
      state({ stepIndex: 2, history: [0, 1] }),
      state({ stepIndex: 3, history: [0, 1] })
    );
    expect(list[0]).toMatchObject({
      event: "tour_step_skipped",
      step_id: "card",
      skipped_by: "tour",
      ms_on_step: 1200,
    });
  });

  it("reports each step a move passes over, never shown", () => {
    const list = events(state(), state({ stepIndex: 3, history: [0] }));
    expect(skips(list)).toEqual(["open-catalog:tour", "card:tour"]);
    expect(list[1]).toMatchObject({ step_number: 3, ms_on_step: 0 });
    expect(list.at(-1)).toMatchObject({
      event: "tour_step_viewed",
      step_id: "map",
    });
  });

  it("reports the first steps a start passes over", () => {
    const list = events(state({ tour: null }), state({ stepIndex: 2 }));
    expect(names(list)).toEqual([
      "tour_started",
      "tour_step_skipped",
      "tour_step_skipped",
      "tour_step_viewed",
    ]);
    expect(skips(list)).toEqual(["welcome:tour", "open-catalog:tour"]);
  });

  it("reports only the step returned to on Back, as a revisit", () => {
    const list = events(
      state({ stepIndex: 2, history: [0, 1] }),
      state({ stepIndex: 1, history: [0], ahead: [2] })
    );
    expect(list).toEqual([
      expect.objectContaining({
        event: "tour_step_viewed",
        step_id: "open-catalog",
        revisit: true,
      }),
    ]);
  });

  describe("moving through steps opened in review", () => {
    // Shown: welcome, open-catalog, then map ("card" was passed over). The
    // user went Back from map to open-catalog.
    const reviewing = state({ stepIndex: 1, history: [0], ahead: [3] });

    it("reports Next to a step already seen as a revisit, passing nothing over again", () => {
      const list = events(
        reviewing,
        state({ stepIndex: 3, history: [0, 1], ahead: [] })
      );
      expect(list).toEqual([
        expect.objectContaining({
          event: "tour_step_viewed",
          step_id: "map",
          revisit: true,
        }),
      ]);
    });

    it("reports no anchor missing on a step left in review", () => {
      // The tour moved on since it was first shown (e.g. its chart cleared).
      hidden = new Set(["datasets-button"]);
      const list = events(
        reviewing,
        state({ stepIndex: 3, history: [0, 1], ahead: [] })
      );
      expect(names(list)).toEqual(["tour_step_viewed"]);
    });

    it("ends on the furthest step reached", () => {
      const list = events(
        reviewing,
        state({ tour: null, stepIndex: 0, lastTourEnd: "closed" })
      );
      expect(list).toEqual([
        expect.objectContaining({
          event: "tour_ended",
          outcome: "closed",
          step_id: "map",
          step_number: 4,
        }),
      ]);
    });
  });

  it("reports a step left while its anchor is not on screen", () => {
    hidden = new Set(["insight-workspace"]);
    const list = events(
      state({ stepIndex: 2, history: [0, 1] }),
      state({ stepIndex: 3, history: [0, 1] })
    );
    expect(list[0]).toEqual({
      event: "tour_target_missing",
      tour_id: "first-run",
      step_id: "card",
      anchor_id: "insight-workspace",
      optional: true,
      ms_on_step: 1200,
    });
    expect(names(list)).toEqual([
      "tour_target_missing",
      "tour_step_skipped",
      "tour_step_viewed",
    ]);
  });

  it("does not report a target the user's own click took away (docked)", () => {
    hidden = new Set(["insight-workspace"]);
    const list = events(
      state({ stepIndex: 2, history: [0, 1], docked: true }),
      state({ stepIndex: 3, history: [0, 1, 2] })
    );
    expect(names(list)).toEqual(["tour_step_viewed"]);
  });

  describe("with a fallback", () => {
    const WITH_FALLBACK: Tour<unknown> = {
      ...TOUR,
      steps: [
        step("welcome"),
        step("dashboard-create", {
          target: anchorTarget("create-dashboard-nudge"),
          fallback: anchorTarget("chat-panel"),
        }),
        step("next"),
      ],
    };
    const leave = () =>
      events(
        state({ tour: WITH_FALLBACK, stepIndex: 1, history: [0] }),
        state({ tour: WITH_FALLBACK, stepIndex: 2, history: [0, 1] })
      ).filter((e) => e.event === "tour_target_missing");

    it("misses nothing while the fallback stands in for the target", () => {
      hidden = new Set(["create-dashboard-nudge"]);
      expect(leave()).toEqual([]);
    });

    it("reports the fallback when neither shows", () => {
      hidden = new Set(["create-dashboard-nudge", "chat-panel"]);
      expect(leave().map((e) => "anchor_id" in e && e.anchor_id)).toEqual([
        "chat-panel",
      ]);
    });
  });

  describe("with an inner anchor (focus)", () => {
    const WITH_FOCUS: Tour<unknown> = {
      ...TOUR,
      steps: [
        step("welcome"),
        step("find-area", {
          target: anchorTarget("areas-panel"),
          focus: anchorTarget("areas-search"),
        }),
        step("next"),
      ],
    };
    const leave = () =>
      events(
        state({ tour: WITH_FOCUS, stepIndex: 1, history: [0] }),
        state({ tour: WITH_FOCUS, stepIndex: 2, history: [0, 1] })
      ).filter((e) => e.event === "tour_target_missing");

    it("reports the inner anchor missing while its target shows", () => {
      hidden = new Set(["areas-search"]);
      expect(leave()).toEqual([
        {
          event: "tour_target_missing",
          tour_id: "first-run",
          step_id: "find-area",
          anchor_id: "areas-search",
          optional: false,
          ms_on_step: 1200,
        },
      ]);
    });

    it("reports only the target when both are gone", () => {
      hidden = new Set(["areas-panel", "areas-search"]);
      expect(leave().map((e) => "anchor_id" in e && e.anchor_id)).toEqual([
        "areas-panel",
      ]);
    });

    it("reports nothing when both show", () => {
      expect(leave()).toEqual([]);
    });
  });

  it("never reports a map target as missing", () => {
    hidden = new Set(["datasets-button", "insight-workspace"]);
    const list = events(
      state({ stepIndex: 3, history: [0, 1, 2] }),
      state({ tour: null, stepIndex: 0, history: [], lastTourEnd: "closed" })
    );
    expect(names(list)).toEqual(["tour_ended"]);
  });

  it("reports how the tour ended, on which step and in which version", () => {
    const end = (lastTourEnd: TourTelemetryState["lastTourEnd"]) =>
      events(
        state({ stepIndex: 1, history: [0] }),
        state({ tour: null, stepIndex: 0, history: [], lastTourEnd })
      );
    expect(end("closed")).toEqual([
      {
        event: "tour_ended",
        tour_id: "first-run",
        tour_version: 3,
        outcome: "closed",
        step_id: "open-catalog",
        step_number: 2,
        step_count: 4,
      },
    ]);
    expect(end("completed")[0]).toMatchObject({ outcome: "completed" });
    expect(end("abandoned")[0]).toMatchObject({ outcome: "abandoned" });
  });

  it("reports the last step for a tour run past its end", () => {
    const list = events(
      state({ stepIndex: 4, history: [0, 1, 2, 3] }),
      state({ tour: null, stepIndex: 0, lastTourEnd: "completed" })
    );
    expect(list).toEqual([
      expect.objectContaining({
        event: "tour_ended",
        step_id: "map",
        step_number: 4,
      }),
    ]);
  });

  it("ends a tour another one replaces with no outcome", () => {
    const other: Tour<unknown> = {
      id: "checklist-ask",
      version: 1,
      steps: [step("a")],
    };
    const list = events(state(), state({ tour: other }));
    expect(list[0]).toMatchObject({
      event: "tour_ended",
      tour_id: "first-run",
      outcome: "abandoned",
    });
    expect(names(list)).toEqual([
      "tour_ended",
      "tour_started",
      "tour_step_viewed",
    ]);
  });
});

describe("checklist ticks", () => {
  const withDone = (
    checklistDone: TourTelemetryState["progress"]["checklistDone"],
    over: Partial<TourTelemetryState> = {}
  ) =>
    state({
      tour: null,
      progress: { ...EMPTY_PROGRESS, checklistDone },
      ...over,
    });

  it("reports each newly ticked item, with how it was ticked", () => {
    expect(
      events(
        withDone(["alerts"]),
        withDone(["alerts", "compare", "own-area"], {
          lastTickedBy: "detected",
        })
      )
    ).toEqual([
      {
        event: "checklist_item_done",
        item_id: "compare",
        ticked_by: "detected",
      },
      {
        event: "checklist_item_done",
        item_id: "own-area",
        ticked_by: "detected",
      },
    ]);
    expect(
      events(
        withDone([]),
        withDone(["dashboard-pdf"], { lastTickedBy: "manual" })
      )
    ).toEqual([
      {
        event: "checklist_item_done",
        item_id: "dashboard-pdf",
        ticked_by: "manual",
      },
    ]);
  });

  it("doesn't report ticks loaded from storage", () => {
    expect(
      events(withDone([], { hydrated: false }), withDone(["alerts"]))
    ).toEqual([]);
  });
});

describe("checklist panel", () => {
  const panel = (
    checklistExpanded: boolean,
    checklistOpenedFrom: TourTelemetryState["checklistOpenedFrom"] = null
  ) => state({ tour: null, checklistExpanded, checklistOpenedFrom });

  it("reports the panel opening, with what opened it", () => {
    expect(events(panel(false), panel(true, "header"))).toEqual([
      { event: "checklist_opened", source: "header" },
    ]);
    expect(events(panel(false, "header"), panel(true, "tour_end"))).toEqual([
      { event: "checklist_opened", source: "tour_end" },
    ]);
  });

  it("reports nothing when it closes or stays open", () => {
    expect(events(panel(true, "header"), panel(false, "header"))).toEqual([]);
    expect(events(panel(true, "header"), panel(true, "header"))).toEqual([]);
  });
});

describe("tour telemetry with the onboarding store", () => {
  beforeEach(() =>
    useOnboardingStore.setState({
      tour: null,
      stepIndex: 0,
      history: [],
      ahead: [],
      progress: EMPTY_PROGRESS,
      hydrated: true,
      tourAbandoned: false,
      lastTourEnd: null,
      userSkips: 0,
      lastTickedBy: null,
      checklistExpanded: false,
      checklistOpenedFrom: null,
    })
  );

  const record = (run: () => void) => {
    const sent: OnboardingTourEvent[] = [];
    const unsubscribe = useOnboardingStore.subscribe((next, prev) =>
      sent.push(
        ...tourTelemetryEvents(prev, next, {
          anchorShown: () => true,
          msOnStep: 0,
        })
      )
    );
    run();
    unsubscribe();
    return sent;
  };
  const store = () => useOnboardingStore.getState();
  const passed = { skipIf: () => true };
  const tour = (...steps: TourStep<unknown>[]): Tour<unknown> => ({
    id: "t",
    version: 2,
    steps,
  });

  it("reports Back and the way forward again as revisits, skipping nothing twice", () => {
    const sent = record(() => {
      store().startTour(
        tour(step("a"), step("b", passed), step("c"), step("d"))
      );
      store().advance(false, 0); // b passed over: c
      store().back(); // a, in review
      store().advance(false, 0); // c again, the furthest step
      store().advance(false, 2); // d, new
    });
    expect(
      sent.map((e) =>
        e.event === "tour_step_viewed"
          ? `${e.step_id}${e.revisit ? " again" : ""}`
          : e.event === "tour_step_skipped"
            ? `skipped ${e.step_id}`
            : e.event
      )
    ).toEqual([
      "tour_started",
      "a",
      "skipped b",
      "c",
      "a again",
      "c again",
      "d",
    ]);
  });

  it("sees a finished tour as completed", () => {
    const sent = record(() => {
      store().startTour(tour(step("a"), step("b")));
      store().advance();
      store().advance();
    });
    expect(sent.at(-1)).toMatchObject({
      event: "tour_ended",
      tour_version: 2,
      outcome: "completed",
      step_id: "b",
    });
    expect(skips(sent)).toEqual([]);
  });

  it("sees a closed tour as closed", () => {
    const sent = record(() => {
      store().startTour(tour(step("a"), step("b")));
      store().endTour(false);
    });
    expect(sent.at(-1)).toMatchObject({ outcome: "closed", step_id: "a" });
  });

  it("sees an abandoned tour as abandoned, after an earlier one finished", () => {
    const sent = record(() => {
      store().startTour(tour(step("a")));
      store().advance();
      store().startTour(tour(step("a"), step("b")));
      store().advance();
      store().abandonTour();
    });
    const ended = sent.filter((e) => e.event === "tour_ended");
    expect(ended).toEqual([
      expect.objectContaining({ outcome: "completed", step_id: "a" }),
      expect.objectContaining({ outcome: "abandoned", step_id: "b" }),
    ]);
  });

  it("reports Skip step as the user's, even when onSkip does the action", () => {
    let done = false;
    const sent = record(() => {
      store().startTour(
        tour(
          step("action", {
            waitFor: () => done,
            onSkip: () => {
              done = true;
            },
          }),
          step("next")
        )
      );
      store().skipStep(0);
    });
    expect(skips(sent)).toEqual(["action:user"]);
    expect(sent.at(-1)).toMatchObject({
      event: "tour_step_viewed",
      step_id: "next",
    });
  });

  it("reports every step one move passes over", () => {
    const sent = record(() => {
      store().startTour(
        tour(step("a"), step("b", passed), step("c", passed), step("d"))
      );
      store().advance();
    });
    expect(skips(sent)).toEqual(["b:tour", "c:tour"]);
    expect(sent.at(-1)).toMatchObject({ step_id: "d" });
  });

  it("reports the first steps a start passes over", () => {
    const sent = record(() =>
      store().startTour(tour(step("a", passed), step("b")))
    );
    expect(names(sent)).toEqual([
      "tour_started",
      "tour_step_skipped",
      "tour_step_viewed",
    ]);
  });

  it("reports a tour that ends inside startTour", () => {
    const sent = record(() =>
      store().startTour(tour(step("a", passed), step("b", passed)))
    );
    expect(names(sent)).toEqual([
      "tour_started",
      "tour_step_skipped",
      "tour_step_skipped",
      "tour_ended",
    ]);
    expect(sent.at(-1)).toMatchObject({
      outcome: "completed",
      step_id: "b",
    });
  });

  it("reports the steps passed over after the last one shown", () => {
    const sent = record(() => {
      store().startTour(tour(step("a"), step("b", passed), step("c", passed)));
      store().advance();
    });
    expect(skips(sent)).toEqual(["b:tour", "c:tour"]);
    expect(sent.at(-1)).toMatchObject({
      event: "tour_ended",
      outcome: "completed",
    });
  });

  it("reports a one-step guide from start to end", () => {
    const sent = record(() => {
      store().startTour(tour(step("only")));
      store().advance(false, 0);
    });
    expect(names(sent)).toEqual([
      "tour_started",
      "tour_step_viewed",
      "tour_ended",
    ]);
    expect(sent.at(-1)).toMatchObject({
      outcome: "completed",
      step_id: "only",
      step_number: 1,
      step_count: 1,
    });
  });

  it("reports a manual tick before the guide that made it ends", () => {
    const sent = record(() => {
      store().startTour(tour(step("first"), step("last")));
      store().advance(false, 0);
      store().markChecklistDone(["dashboard-pdf"], "manual");
      store().endTour(true);
    });
    expect(names(sent)).toEqual([
      "tour_started",
      "tour_step_viewed",
      "tour_step_viewed",
      "checklist_item_done",
      "tour_ended",
    ]);
    expect(sent.at(-2)).toEqual({
      event: "checklist_item_done",
      item_id: "dashboard-pdf",
      ticked_by: "manual",
    });
  });

  it("reports the checklist opened from the header, once", () => {
    const sent = record(() => {
      store().openChecklist("header");
      store().openChecklist("header");
      store().closeChecklist();
    });
    expect(sent).toEqual([{ event: "checklist_opened", source: "header" }]);
  });

  it("reports nothing when a tour starts over an open checklist", () => {
    store().openChecklist("header");
    const sent = record(() => store().startTour(tour(step("a"))));
    expect(names(sent)).toEqual(["tour_started", "tour_step_viewed"]);
  });

  it("reports a last step the tour passes over on the way out", () => {
    const sent = record(() => {
      store().startTour(tour(step("a"), step("b")));
      store().advance(false, 0);
      store().advance(true, 1);
    });
    expect(skips(sent)).toEqual(["b:tour"]);
    expect(sent.at(-1)).toMatchObject({ event: "tour_ended" });
  });
});
