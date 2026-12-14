import type { AssignableUserType } from "@/app/schemas/api/admin/users/patch";
import type { ManagedUser } from "./managed-user";
import { ASSIGNABLE_USER_TYPES, USER_TYPES } from "./user-types";

export interface TypeChange {
  user: ManagedUser;
  from: AssignableUserType;
  to: AssignableUserType;
}

/** The same changes the other way: each user back to the type they had. */
export const reversed = (changes: readonly TypeChange[]): TypeChange[] =>
  changes.map(({ user, from, to }) => ({ user, from: to, to: from }));

export type BulkUserType = Exclude<AssignableUserType, "superuser">;

/**
 * The types a bulk change can give. Making or removing a superuser stays a
 * change to one person, with its own confirm.
 */
export const BULK_USER_TYPES = ASSIGNABLE_USER_TYPES.filter(
  (t): t is BulkUserType => t !== "superuser"
);

interface BulkPlan {
  changes: TypeChange[];
  /** Users who already have the new type. */
  unchanged: number;
  /**
   * Superusers and machine accounts: a bulk change leaves them alone. The
   * page is for superusers, so this leaves out the person using it too.
   */
  leftOut: ManagedUser[];
}

export function planBulkChange(
  users: readonly ManagedUser[],
  to: BulkUserType
): BulkPlan {
  const plan: BulkPlan = { changes: [], unchanged: 0, leftOut: [] };
  for (const user of users) {
    const from = user.userType;
    if (from === "superuser" || from === "machine") plan.leftOut.push(user);
    else if (from === to) plan.unchanged += 1;
    else plan.changes.push({ user, from, to });
  }
  return plan;
}

interface ChangeGroup {
  from: AssignableUserType;
  count: number;
  /** The new type gives less access than the old one. */
  demotes: boolean;
}

const rank = (t: AssignableUserType) => USER_TYPES.indexOf(t);

/** A plan's changes counted by the type each user has now, least access first. */
export function changeGroups(
  { changes }: BulkPlan,
  to: BulkUserType
): ChangeGroup[] {
  const counts = new Map<AssignableUserType, number>();
  for (const { from } of changes) counts.set(from, (counts.get(from) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([from, count]) => ({
      from,
      count,
      demotes: rank(from) > rank(to),
    }));
}

export interface BatchResult {
  saved: TypeChange[];
  failed: { change: TypeChange; error: Error }[];
}

/**
 * Saves the changes one at a time, so a long list never floods the API with
 * requests at once. A failed change does not stop the ones after it.
 */
export async function saveEach(
  changes: readonly TypeChange[],
  save: (change: TypeChange) => Promise<unknown>,
  onProgress: (done: number) => void
): Promise<BatchResult> {
  const result: BatchResult = { saved: [], failed: [] };
  for (const change of changes) {
    try {
      await save(change);
      result.saved.push(change);
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      result.failed.push({ change, error });
    }
    onProgress(result.saved.length + result.failed.length);
  }
  return result;
}
