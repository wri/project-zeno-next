import { describe, expect, it, vi } from "vitest";
import type { UserType } from "@/app/schemas/api/admin/users/get";
import { toManagedUser } from "../managed-user";
import {
  BULK_USER_TYPES,
  changeGroups,
  planBulkChange,
  reversed,
  saveEach,
  type TypeChange,
} from "../type-changes";

const user = (id: string, userType: UserType) =>
  toManagedUser({ id, email: `${id}@example.org`, userType });

const users = [
  user("r1", "regular"),
  user("a1", "admin"),
  user("p1", "pro"),
  user("r2", "regular"),
  user("s1", "superuser"),
  user("m1", "machine"),
];

const ids = (changes: readonly TypeChange[]) => changes.map((c) => c.user.id);

describe("BULK_USER_TYPES", () => {
  it("leaves out superuser, which stays a change to one person", () => {
    expect(BULK_USER_TYPES).toEqual(["regular", "pro", "admin"]);
  });
});

describe("planBulkChange", () => {
  it("changes everyone else, skips those who have the type already", () => {
    const plan = planBulkChange(users, "pro");
    expect(plan.changes).toEqual([
      { user: users[0], from: "regular", to: "pro" },
      { user: users[1], from: "admin", to: "pro" },
      { user: users[3], from: "regular", to: "pro" },
    ]);
    expect(plan.unchanged).toBe(1);
  });

  it("leaves out superusers and machine accounts for any type", () => {
    for (const to of BULK_USER_TYPES) {
      expect(planBulkChange(users, to).leftOut.map((u) => u.id)).toEqual([
        "s1",
        "m1",
      ]);
    }
  });
});

describe("changeGroups", () => {
  it("counts by current type, least access first, flagging demotions", () => {
    expect(changeGroups(planBulkChange(users, "pro"), "pro")).toEqual([
      { from: "regular", count: 2, demotes: false },
      { from: "admin", count: 1, demotes: true },
    ]);
    expect(changeGroups(planBulkChange(users, "regular"), "regular")).toEqual([
      { from: "pro", count: 1, demotes: true },
      { from: "admin", count: 1, demotes: true },
    ]);
  });

  it("is empty when nobody changes", () => {
    const plan = planBulkChange([user("p1", "pro")], "pro");
    expect(changeGroups(plan, "pro")).toEqual([]);
  });
});

describe("reversed", () => {
  it("puts each user back to the type they had", () => {
    const { changes } = planBulkChange(users, "pro");
    expect(reversed(changes)).toEqual([
      { user: users[0], from: "pro", to: "regular" },
      { user: users[1], from: "pro", to: "admin" },
      { user: users[3], from: "pro", to: "regular" },
    ]);
  });
});

describe("saveEach", () => {
  const { changes } = planBulkChange(users, "pro");

  it("saves one at a time, in order, reporting progress", async () => {
    const order: string[] = [];
    let inFlight = 0;
    const save = vi.fn(async (c: TypeChange) => {
      inFlight += 1;
      expect(inFlight).toBe(1);
      await Promise.resolve();
      order.push(c.user.id);
      inFlight -= 1;
    });
    const progress: number[] = [];

    const result = await saveEach(changes, save, (n) => progress.push(n));

    expect(order).toEqual(["r1", "a1", "r2"]);
    expect(progress).toEqual([1, 2, 3]);
    expect(ids(result.saved)).toEqual(["r1", "a1", "r2"]);
    expect(result.failed).toEqual([]);
  });

  it("goes on after a failure and reports each one", async () => {
    const save = async (c: TypeChange) => {
      if (c.user.id === "r1") throw new Error("User not found");
      if (c.user.id === "r2") throw "offline";
    };
    const progress: number[] = [];

    const result = await saveEach(changes, save, (n) => progress.push(n));

    expect(progress).toEqual([1, 2, 3]);
    expect(ids(result.saved)).toEqual(["a1"]);
    expect(
      result.failed.map((f) => [f.change.user.id, f.error.message])
    ).toEqual([
      ["r1", "User not found"],
      ["r2", "offline"],
    ]);
  });
});
