import { useRef, useState } from "react";
import { toaster } from "@/src/shared/ui/toaster";
import type { AssignableUserType } from "@/app/schemas/api/admin/users/patch";
import { toSentenceCase } from "@/src/shared/lib/format-text/format-text";
import {
  useAdminUserTypeUpdate,
  usePendingUserTypes,
} from "../api/admin-user-type-update";
import { formatCount, usersLabel } from "../lib/format";
import type { ManagedUser } from "../lib/managed-user";
import {
  reversed,
  saveEach,
  type BatchResult,
  type TypeChange,
} from "../lib/type-changes";

// How many failed emails the toast names before "and N more".
const FAILED_NAMED = 3;

interface ResultToast {
  type: "success" | "warning" | "error";
  title: string;
  description: string;
}

/** The toast that reports a finished bulk change. */
function bulkResultToast({ saved, failed }: BatchResult): ResultToast {
  const total = saved.length + failed.length;
  const types = new Set(saved.map((c) => c.to));
  const savedText =
    saved.length === 0
      ? ""
      : types.size === 1
        ? `${usersLabel(saved.length)} ${saved.length === 1 ? "is" : "are"} now ${toSentenceCase(saved[0].to)}.`
        : `${usersLabel(saved.length)} updated.`;
  if (failed.length === 0) {
    return { type: "success", title: "Users updated", description: savedText };
  }
  const named = failed.slice(0, FAILED_NAMED).map((f) => f.change.user.email);
  const more = failed.length - named.length;
  const notChanged = `Not changed: ${named.join(", ")}${more > 0 ? ` and ${formatCount(more)} more` : ""}. ${failed[0].error.message || "Could not update user type."}`;
  return {
    type: saved.length === 0 ? "error" : "warning",
    title:
      saved.length === 0
        ? "Update failed"
        : `${formatCount(failed.length)} of ${formatCount(total)} updates failed`,
    description: [savedText, notChanged].filter(Boolean).join(" "),
  };
}

/**
 * A change to or from superuser waits for a confirm. Any other change saves
 * at once, and its toast offers Undo. A bulk change saves each user in turn;
 * its toast shows progress, then offers Undo for the users it changed.
 */
export function useUserTypeChange() {
  const { mutateAsync } = useAdminUserTypeUpdate();
  const saving = usePendingUserTypes();
  const [confirming, setConfirming] = useState<TypeChange | null>(null);
  // Every user in a running bulk change, and the type each is getting.
  const [bulk, setBulk] = useState(new Map<string, AssignableUserType>());
  // A newer change to a user makes an older Undo that covers them wrong;
  // close it. A bulk toast is listed under each user it changed.
  const undoToasts = useRef(new Map<string, string>());
  const bulkRunning = useRef(false);

  const closeStaleUndos = (changes: readonly TypeChange[]) => {
    for (const { user } of changes) {
      const stale = undoToasts.current.get(user.id);
      if (stale) toaster.dismiss(stale);
      undoToasts.current.delete(user.id);
    }
  };
  const trackUndo = (changes: readonly TypeChange[], toastId: string) => {
    for (const { user } of changes) undoToasts.current.set(user.id, toastId);
  };
  const saveOne = ({ user, to }: TypeChange) =>
    mutateAsync({ userId: user.id, userType: to });

  const save = async (change: TypeChange, undoable: boolean) => {
    closeStaleUndos([change]);
    try {
      await saveOne(change);
    } catch (err) {
      toaster.create({
        title: "Update failed",
        description: (err as Error).message || "Could not update user type.",
        type: "error",
        duration: 5000,
      });
      return;
    }
    const id = toaster.create({
      title: "User updated",
      description: `${change.user.email} is now ${toSentenceCase(change.to)}.`,
      type: "success",
      duration: undoable ? 6000 : 3000,
      action: undoable
        ? {
            label: "Undo",
            onClick: () => save(reversed([change])[0], false),
          }
        : undefined,
    });
    if (undoable) trackUndo([change], id);
  };

  const saveBulk = async (changes: TypeChange[], undoable: boolean) => {
    // The button is disabled while one runs, but an older toast's Undo is
    // not: two runs at once would clear each other's saving rows.
    if (bulkRunning.current) {
      toaster.create({
        title: "Wait for the current change to finish",
        type: "info",
        duration: 4000,
      });
      return;
    }
    bulkRunning.current = true;
    closeStaleUndos(changes);
    setBulk(new Map(changes.map((c) => [c.user.id, c.to])));
    const total = formatCount(changes.length);
    const id = toaster.create({
      type: "loading",
      title: `Updating ${usersLabel(changes.length)}`,
      description: `0 of ${total} done`,
    });
    // An update to a closed toast opens it again: once closed, progress
    // stays closed. The result below opens it anyway, with Undo.
    const result = await saveEach(changes, saveOne, (done) => {
      if (toaster.isVisible(id)) {
        toaster.update(id, {
          description: `${formatCount(done)} of ${total} done`,
        });
      }
    });
    bulkRunning.current = false;
    setBulk(new Map());
    const canUndo = undoable && result.saved.length > 0;
    toaster.update(id, {
      ...bulkResultToast(result),
      duration: canUndo ? 10000 : 6000,
      action: canUndo
        ? {
            label: "Undo",
            onClick: () => saveBulk(reversed(result.saved), false),
          }
        : undefined,
    });
    if (canUndo) trackUndo(result.saved, id);
  };

  return {
    /** The type a row shows: the one being confirmed or saved, else its own. */
    shownType: (user: ManagedUser) =>
      confirming?.user.id === user.id
        ? confirming.to
        : (bulk.get(user.id) ?? saving.get(user.id) ?? user.userType),
    isSaving: (user: ManagedUser) => bulk.has(user.id) || saving.has(user.id),
    /** A bulk change is saving; another waits until it ends. */
    bulkRunning: bulk.size > 0,
    request: (change: TypeChange) => {
      if (change.from === "superuser" || change.to === "superuser") {
        setConfirming(change);
      } else {
        save(change, true);
      }
    },
    requestBulk: (changes: TypeChange[]) => saveBulk(changes, true),
    confirming,
    confirm: () => {
      if (confirming) save(confirming, false);
      setConfirming(null);
    },
    cancel: () => setConfirming(null),
  };
}
