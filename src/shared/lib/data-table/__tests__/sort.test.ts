import { describe, expect, it } from "vitest";
import { nextSort, type Sort, type SortDirection } from "../sort";

type Key = "email" | "joined";

describe("nextSort", () => {
  it.each<[string, Sort<Key>, Key, SortDirection | undefined, Sort<Key>]>([
    [
      "the same column flips to descending",
      { key: "email", direction: "asc" },
      "email",
      undefined,
      { key: "email", direction: "desc" },
    ],
    [
      "the same column flips back to ascending",
      { key: "email", direction: "desc" },
      "email",
      undefined,
      { key: "email", direction: "asc" },
    ],
    [
      "a new column starts A to Z",
      { key: "joined", direction: "desc" },
      "email",
      undefined,
      { key: "email", direction: "asc" },
    ],
    [
      "a new column starts in the direction asked for",
      { key: "email", direction: "asc" },
      "joined",
      "desc",
      { key: "joined", direction: "desc" },
    ],
    [
      "the first direction only applies to a new column",
      { key: "joined", direction: "desc" },
      "joined",
      "desc",
      { key: "joined", direction: "asc" },
    ],
  ])("%s", (_, current, key, firstDirection, expected) => {
    expect(nextSort(current, key, firstDirection)).toEqual(expected);
  });
});
