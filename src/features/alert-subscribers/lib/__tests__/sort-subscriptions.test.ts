import { describe, expect, it } from "vitest";
import type { Sort } from "@/src/shared/lib/data-table";
import { sortSubscriptions, type SortKey } from "../sort-subscriptions";
import { subscription } from "./fixtures";

// API order: oldest first.
const subscriptions = [
  subscription("1", { user_email: "cy@example.org", aoi_type: "custom" }),
  subscription("2", { user_email: "ana@example.org", aoi_type: "admin" }),
  subscription("3", {
    user_email: "bo@example.org",
    aoi_type: "protected_area",
    dataset: "viirs_fire_alerts",
  }),
  subscription("4", { user_email: "ana@example.org", aoi_type: "custom" }),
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
  ])("%j", (sort, expected) => {
    expect(order(sort)).toEqual(expected);
  });

  it("returns a copy", () => {
    const before = subscriptions.map((s) => s.id);
    order({ key: "email", direction: "desc" });
    expect(subscriptions.map((s) => s.id)).toEqual(before);
  });
});
