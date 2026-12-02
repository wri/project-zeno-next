import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import useChatStore from "@/app/store/chatStore";

import { writeProgress } from "../../lib/progress-storage";
import { EMPTY_PROGRESS } from "../../model/onboarding-progress";
import useOnboardingStore from "../../model/onboarding-store";
import { firstRunTourStarts } from "../first-run-start";

/** A plain object standing in for localStorage (node has none). */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  } as Storage;
}

let storage: Storage;
let desktop: boolean;

/** The page the browser shows, as `firstRunTourStarts` reads it by default. */
function visit(url: string) {
  const { pathname, search } = new URL(url, "https://example.org");
  vi.stubGlobal("window", {
    location: { pathname, search },
    localStorage: storage,
    matchMedia: () => ({ matches: desktop }),
  });
}

const stored = (tourOutcome: "completed" | "skipped") =>
  writeProgress(storage, { ...EMPTY_PROGRESS, tourOutcome });

beforeEach(() => {
  storage = memoryStorage();
  desktop = true;
  useOnboardingStore.setState({
    tour: null,
    progress: EMPTY_PROGRESS,
    hydrated: false,
    tourAbandoned: false,
  });
  useChatStore.setState({ currentThreadId: null });
});

afterEach(() => vi.unstubAllGlobals());

describe("firstRunTourStarts", () => {
  it("is true on a first visit to a new conversation, with the flag on", () => {
    visit("/app?ff=onboarding");
    expect(firstRunTourStarts()).toBe(true);
  });

  it("reads stored progress before the tour has loaded it", () => {
    // What's new asks as it mounts, before OnboardingTour hydrates the store.
    stored("completed");
    visit("/app?ff=onboarding");
    expect(firstRunTourStarts()).toBe(false);
  });

  it("follows the loaded progress once there is some", () => {
    visit("/app?ff=onboarding");
    useOnboardingStore.getState().hydrate(EMPTY_PROGRESS);
    expect(firstRunTourStarts()).toBe(true);
    // The tour ends in this visit: it does not start again.
    useOnboardingStore.getState().recordTourOutcome("completed");
    expect(firstRunTourStarts()).toBe(false);
  });

  it.each([
    ["with the flag off", "/app", () => {}],
    [
      "on the mobile layout, which has no tour",
      "/app?ff=onboarding",
      () => (desktop = false),
    ],
    ["on a ?prompt= visit", "/app?ff=onboarding&prompt=Peru", () => {}],
    [
      "once the tour was finished",
      "/app?ff=onboarding",
      () => stored("completed"),
    ],
    [
      "once the tour was skipped",
      "/app?ff=onboarding",
      () => stored("skipped"),
    ],
    ["on a thread page", "/app/threads/t1?ff=onboarding", () => {}],
    [
      "once a question was sent",
      "/app?ff=onboarding",
      () => useChatStore.setState({ currentThreadId: "t1" }),
    ],
  ])("is false %s", (_, url, arrange) => {
    arrange();
    visit(url);
    expect(firstRunTourStarts()).toBe(false);
  });

  it("is true from the Take the tour link, after the tour was done", () => {
    stored("completed");
    visit("/app?ff=onboarding&tour=1");
    expect(firstRunTourStarts()).toBe(true);
  });

  it("decides for the page it is given, as the tour's own start does", () => {
    visit("/");
    expect(
      firstRunTourStarts({
        pathname: "/app",
        params: new URLSearchParams("ff=onboarding"),
      })
    ).toBe(true);
  });
});
