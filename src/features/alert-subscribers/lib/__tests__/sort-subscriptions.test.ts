import { describe, expect, it } from "vitest";
import type { Sort } from "@/src/shared/lib/data-table";
import {
  DEFAULT_SORT,
  firstDirection,
  sortSubscriptions,
  type SortKey,
} from "../sort-subscriptions";
import { subscription } from "./fixtures";

// API order: oldest first.
const subscriptions = [
  subscription("1", {
    user_email: "cy@example.org",
    aoi_type: "custom",
    created_at: "2026-11-04T09:00:00",
  }),
  subscription("2", {
    user_email: "ana@example.org",
    aoi_type: "admin",
    created_at: "2026-11-20T08:00:00",
  }),
  subscription("3", {
    user_email: "bo@example.org",
    aoi_type: "protected_area",
    dataset: "viirs_fire_alerts",
    created_at: "2026-11-20T08:00:00",
  }),
  // The same day as 2 and 3, but later in it.
  subscription("4", {
    user_email: "ana@example.org",
    aoi_type: "custom",
    created_at: "2026-11-20T21:15:00",
  }),
];

const order = (sort: Sort<SortKey>) =>
  sortSubscriptions(subscriptions, sort).map((s) => s.id);

describe("sortSubscriptions", () => {
  it.each<[Sort<SortKey>, string[]]>([
    // One subscriber's rows keep their order, oldest first.
    [{ key: "email", direction: "asc" }, ["sub-2", "sub-4", "sub-3", "sub-1"]],
    [{ key: "email", direction: "desc" }, ["sub-1", "sub-3", "sub-2", "sub-4"]],
    // By label (Administrative, Custom, Protected); ties by email A to Z.
    [
      { key: "aoiType", direction: "asc" },
      ["sub-2", "sub-4", "sub-1", "sub-3"],
    ],
    [
      { key: "aoiType", direction: "desc" },
      ["sub-3", "sub-4", "sub-1", "sub-2"],
    ],
    // "Integrated alerts" sorts before the unlabelled "viirs_fire_alerts".
    [
      { key: "dataset", direction: "asc" },
      ["sub-2", "sub-4", "sub-1", "sub-3"],
    ],
    [
      { key: "dataset", direction: "desc" },
      ["sub-3", "sub-2", "sub-4", "sub-1"],
    ],
    // By the start time, not only the day; ties (2, 3) by email A to Z.
    [
      { key: "subscribed", direction: "asc" },
      ["sub-1", "sub-2", "sub-3", "sub-4"],
    ],
    [
      { key: "subscribed", direction: "desc" },
      ["sub-4", "sub-2", "sub-3", "sub-1"],
    ],
  ])("%j", (sort, expected) => {
    expect(order(sort)).toEqual(expected);
  });

  it("starts newest first", () => {
    expect(DEFAULT_SORT).toEqual({ key: "subscribed", direction: "desc" });
    expect(firstDirection("subscribed")).toBe("desc");
    expect(firstDirection("email")).toBe("asc");
  });

  it("returns a copy", () => {
    const before = subscriptions.map((s) => s.id);
    order({ key: "email", direction: "desc" });
    expect(subscriptions.map((s) => s.id)).toEqual(before);
  });
});
