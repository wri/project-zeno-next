import { describe, it, expect } from "vitest";

import {
  firstMessageRedirectPath,
  isAppRoute,
  isDashboardDetailRoute,
  mapTabHref,
  newConversationTarget,
  threadClickTarget,
} from "../threadNavigation";

describe("isAppRoute", () => {
  it("matches the app root and its subroutes", () => {
    expect(isAppRoute("/app")).toBe(true);
    expect(isAppRoute("/app/threads/t-1")).toBe(true);
  });

  it("rejects other surfaces and /app-prefixed lookalikes", () => {
    expect(isAppRoute("/dashboards/abc")).toBe(false);
    expect(isAppRoute("/application")).toBe(false);
    expect(isAppRoute(null)).toBe(false);
  });
});

describe("isDashboardDetailRoute", () => {
  it("matches a single dashboard's detail page", () => {
    expect(isDashboardDetailRoute("/dashboards/abc")).toBe(true);
  });

  it("rejects the list page, the map, and null", () => {
    expect(isDashboardDetailRoute("/dashboards")).toBe(false);
    expect(isDashboardDetailRoute("/app/threads/t-1")).toBe(false);
    expect(isDashboardDetailRoute(null)).toBe(false);
  });
});

describe("firstMessageRedirectPath", () => {
  it("rewrites to the thread URL from the app root", () => {
    expect(firstMessageRedirectPath("/app", "t-1")).toBe("/app/threads/t-1");
  });

  it("rewrites to the thread URL from app subroutes", () => {
    expect(firstMessageRedirectPath("/app/threads/old", "t-1")).toBe(
      "/app/threads/t-1"
    );
  });

  it("keeps the hidden-feature flags across the rewrite", () => {
    expect(firstMessageRedirectPath("/app", "t-1", "?ff=dashboard")).toBe(
      "/app/threads/t-1?ff=dashboard"
    );
  });

  it("keeps multi-flag ff values intact", () => {
    const path = firstMessageRedirectPath(
      "/app",
      "t-1",
      "?ff=dashboard,analysis"
    );
    expect(path).toBe("/app/threads/t-1?ff=dashboard%2Canalysis");
    // Round-trips through URLSearchParams to the original flag list.
    const query = new URLSearchParams(path!.split("?")[1]);
    expect(query.get("ff")).toBe("dashboard,analysis");
  });

  it("does not carry unrelated params across the rewrite", () => {
    expect(firstMessageRedirectPath("/app", "t-1", "?prompt=hello")).toBe(
      "/app/threads/t-1"
    );
  });

  it("stays put on a dashboard page", () => {
    expect(firstMessageRedirectPath("/dashboards/abc", "t-1")).toBeNull();
  });

  it("does not treat /apple-like prefixes as the app surface", () => {
    expect(firstMessageRedirectPath("/application", "t-1")).toBeNull();
  });

  it("stays put when the pathname is unknown", () => {
    expect(firstMessageRedirectPath(null, "t-1")).toBeNull();
  });
});

describe("newConversationTarget", () => {
  it("resets in place on a dashboard detail page", () => {
    expect(newConversationTarget("/dashboards/abc")).toEqual({
      kind: "reset-in-place",
    });
  });

  it("navigates from the dashboards list (no chat panel there)", () => {
    expect(newConversationTarget("/dashboards")).toEqual({
      kind: "navigate",
      href: "/app",
    });
  });

  it("navigates plainly from the map surface or an unknown pathname", () => {
    expect(newConversationTarget("/app/threads/t-1")).toEqual({
      kind: "navigate",
      href: "/app",
    });
    expect(newConversationTarget(null)).toEqual({
      kind: "navigate",
      href: "/app",
    });
  });
});

describe("threadClickTarget", () => {
  it("loads in place on a dashboard detail page", () => {
    expect(
      threadClickTarget("/dashboards/abc", "t-1", "?ff=dashboard")
    ).toEqual({
      kind: "load-in-place",
    });
  });

  it("navigates from the dashboards list, keeping the feature gate open", () => {
    expect(threadClickTarget("/dashboards", "t-1", "?ff=dashboard")).toEqual({
      kind: "navigate",
      href: "/app/threads/t-1?ff=dashboard",
    });
  });

  it("navigates on the map surface, carrying the current ff flags", () => {
    expect(threadClickTarget("/app", "t-1", "?ff=dashboard,analysis")).toEqual({
      kind: "navigate",
      href: "/app/threads/t-1?ff=dashboard%2Canalysis",
    });
  });

  it("navigates plainly without flags or a known pathname", () => {
    expect(threadClickTarget("/app", "t-1")).toEqual({
      kind: "navigate",
      href: "/app/threads/t-1",
    });
    expect(threadClickTarget(null, "t-1", null)).toEqual({
      kind: "navigate",
      href: "/app/threads/t-1",
    });
  });

  it("does not carry unrelated params into the thread link", () => {
    expect(threadClickTarget("/app", "t-1", "?prompt=hello")).toEqual({
      kind: "navigate",
      href: "/app/threads/t-1",
    });
  });
});

describe("mapTabHref", () => {
  it("links to the live thread when a conversation is under way", () => {
    expect(mapTabHref("t-1")).toBe("/app/threads/t-1");
  });

  it("links to the resetting new-thread page when idle", () => {
    expect(mapTabHref(null)).toBe("/app");
  });
});

describe("firstMessageRedirectPath with map parameters", () => {
  it("carries the map parameters and the flags, and drops the rest", () => {
    expect(
      firstMessageRedirectPath(
        "/app",
        "t1",
        "?prompt=hi&ff=dashboards&layers=tcl;canopy=30&areas=gadm:BRA+gadm:ARG&view=1,2,3&v=1"
      )
    ).toBe(
      "/app/threads/t1?ff=dashboards&layers=tcl;canopy=30&areas=gadm:BRA+gadm:ARG&view=1,2,3&v=1"
    );
  });
});
