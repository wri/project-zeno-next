import { describe, expect, it } from "vitest";

import {
  isTourLocale,
  routeChangeEndsTour,
  shouldStartTour,
  startTourHref,
} from "../tour-entry";

describe("isTourLocale", () => {
  it("is true for English only", () => {
    expect(isTourLocale("en")).toBe(true);
    expect(isTourLocale("es")).toBe(false);
  });
});

describe("startTourHref", () => {
  it("keeps the feature flags and adds the start param", () => {
    expect(startTourHref("?ff=dashboard,net-flux")).toBe(
      "/app?ff=dashboard%2Cnet-flux&tour=1"
    );
  });

  it("drops everything else, so a landing prompt isn't re-sent", () => {
    expect(startTourHref("?ff=dashboard&prompt=hello&x=1")).toBe(
      "/app?ff=dashboard&tour=1"
    );
  });

  it("works without any flags", () => {
    expect(startTourHref("")).toBe("/app?tour=1");
  });
});

describe("shouldStartTour", () => {
  const fresh = {
    pathname: "/app",
    firstVisit: true,
    conversationStarted: false,
    tourAbandoned: false,
  };
  const at = (search: string, overrides: Partial<typeof fresh> = {}) =>
    shouldStartTour({
      ...fresh,
      ...overrides,
      params: new URLSearchParams(search),
    });

  it("starts by itself on a first visit to a fresh conversation", () => {
    expect(at("")).toBe(true);
  });

  it("doesn't start by itself while a landing prompt is being answered", () => {
    expect(at("?prompt=Forest%20loss%20in%20Kenya")).toBe(false);
  });

  it("starts by itself on the next plain visit, as no outcome was recorded", () => {
    expect(at("?prompt=hi")).toBe(false);
    expect(at("")).toBe(true);
  });

  it("starts when asked, on a first visit or not", () => {
    expect(at("?tour=1", { firstVisit: false })).toBe(true);
    expect(at("?tour=1")).toBe(true);
  });

  it("doesn't start by itself once the first-run tour has an outcome", () => {
    expect(at("", { firstVisit: false })).toBe(false);
  });

  it("starts only on a fresh conversation, even when asked", () => {
    expect(at("", { pathname: "/app/threads/t-1" })).toBe(false);
    expect(at("?tour=1", { pathname: "/app/threads/t-1" })).toBe(false);
    expect(at("", { conversationStarted: true })).toBe(false);
    expect(at("?tour=1", { conversationStarted: true })).toBe(false);
  });

  it("doesn't restart by itself after a tour was abandoned this session", () => {
    expect(at("", { tourAbandoned: true })).toBe(false);
  });

  it("still starts when asked after a tour was abandoned", () => {
    expect(at("?tour=1", { tourAbandoned: true })).toBe(true);
  });
});

describe("routeChangeEndsTour", () => {
  it("keeps the tour on its own question's move to the new thread", () => {
    expect(
      routeChangeEndsTour("/app", "/app/threads/t-1", "/app/threads/t-1")
    ).toBe(false);
  });

  it("ends the tour on a move to any other thread", () => {
    expect(
      routeChangeEndsTour("/app", "/app/threads/t-2", "/app/threads/t-1")
    ).toBe(true);
    expect(routeChangeEndsTour("/app", "/app/threads/t-1", null)).toBe(true);
    expect(
      routeChangeEndsTour(
        "/app/threads/t-1",
        "/app/threads/t-2",
        "/app/threads/t-2"
      )
    ).toBe(true);
  });

  it("ends the tour when leaving a thread or the map", () => {
    expect(
      routeChangeEndsTour("/app/threads/t-1", "/app", "/app/threads/t-1")
    ).toBe(true);
    expect(routeChangeEndsTour("/app", "/dashboards", null)).toBe(true);
  });

  it("keeps the tour when only the query changes", () => {
    expect(routeChangeEndsTour("/app", "/app", null)).toBe(false);
  });
});
