import type { AssignableUserType } from "@/app/schemas/api/admin/users/patch";
import { toSentenceCase } from "@/src/shared/lib/format-text/format-text";
import { countLabel, formatCount } from "./format";
import type { ManagedUser } from "./managed-user";
import { ASSIGNABLE_USER_TYPES, USER_TYPES } from "./user-types";

export interface TypeChange {
  user: ManagedUser;
  from: AssignableUserType;
  to: AssignableUserType;
}

/** The change the other way: the user back to the type they had. */
export const reverse = ({ user, from, to }: TypeChange): TypeChange => ({
  user,
  from: to,
  to: from,
});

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
  /** The type every change gives. */
  to: BulkUserType;
  /** Users who already have the new type. */
  unchanged: number;
  /**
   * Superusers and machine accounts: a bulk change leaves them alone. The
   * page is for superusers, so this leaves out the person using it too.
   */
  leftOut: Record<"superuser" | "machine", number>;
}

export function planBulkChange(
  users: readonly ManagedUser[],
  to: BulkUserType
): BulkPlan {
  const plan: BulkPlan = {
    changes: [],
    to,
    unchanged: 0,
    leftOut: { superuser: 0, machine: 0 },
  };
  for (const user of users) {
    const from = user.userType;
    if (from === "superuser" || from === "machine") plan.leftOut[from] += 1;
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
export const changeGroups = (plan: BulkPlan): ChangeGroup[] =>
  ASSIGNABLE_USER_TYPES.map((from) => ({
    from,
    count: plan.changes.filter((c) => c.from === from).length,
    demotes: rank(from) > rank(plan.to),
  })).filter((g) => g.count > 0);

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

// How many failed emails the toast names before "and N more".
const FAILED_NAMED = 3;

export interface ResultToast {
  type: "success" | "warning" | "error";
  title: string;
  description: string;
}

/** The toast that reports a finished bulk change. */
export function bulkResultToast({ saved, failed }: BatchResult): ResultToast {
  const total = saved.length + failed.length;
  const types = new Set(saved.map((c) => c.to));
  const savedText =
    saved.length === 0
      ? ""
      : types.size === 1
        ? `${countLabel(saved.length, "user is", "users are")} now ${toSentenceCase(saved[0].to)}.`
        : `${countLabel(saved.length, "user")} updated.`;
  if (failed.length === 0) {
    return { type: "success", title: "Users updated", description: savedText };
  }
  const named = failed.slice(0, FAILED_NAMED).map((f) => f.change.user.email);
  const more = failed.length - named.length;
  const notChanged = `Not changed: ${named.join(", ")}${more > 0 ? ` and ${formatCount(more)} more` : ""}. ${failed[0].error.message}`;
  return {
    type: saved.length === 0 ? "error" : "warning",
    title:
      saved.length === 0
        ? "Update failed"
        : `${formatCount(failed.length)} of ${formatCount(total)} updates failed`,
    description: [savedText, notChanged].filter(Boolean).join(" "),
  };
}
