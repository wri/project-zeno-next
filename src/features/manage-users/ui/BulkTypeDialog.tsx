import { useState } from "react";
import {
  Button,
  Dialog,
  Field,
  Flex,
  NativeSelect,
  Portal,
  Text,
} from "@chakra-ui/react";
import { toSentenceCase } from "@/src/shared/lib/format-text/format-text";
import { formatCount, usersLabel } from "../lib/format";
import type { ManagedUser } from "../lib/managed-user";
import {
  BULK_USER_TYPES,
  changeGroups,
  planBulkChange,
  type BulkUserType,
  type TypeChange,
} from "../lib/type-changes";

/** "2 superusers and 1 machine account" */
function leftOutText(users: readonly ManagedUser[]) {
  const superusers = users.filter((u) => u.userType === "superuser").length;
  const machines = users.length - superusers;
  return [
    superusers > 0 &&
      `${formatCount(superusers)} ${superusers === 1 ? "superuser" : "superusers"}`,
    machines > 0 &&
      `${formatCount(machines)} ${machines === 1 ? "machine account" : "machine accounts"}`,
  ]
    .filter(Boolean)
    .join(" and ");
}

/** The dialog's body; it mounts on each open, so no type starts chosen. */
function BulkTypeForm({
  users,
  onConfirm,
}: {
  users: readonly ManagedUser[];
  onConfirm: (changes: TypeChange[]) => void;
}) {
  const [to, setTo] = useState<BulkUserType | null>(null);
  const plan = to ? planBulkChange(users, to) : null;

  return (
    <>
      <Dialog.Body display="flex" flexDirection="column" gap={4}>
        <Field.Root id="bulk-user-type">
          <Field.Label>New type</Field.Label>
          <NativeSelect.Root size="sm" width="44">
            <NativeSelect.Field
              value={to ?? ""}
              onChange={(e) =>
                setTo(BULK_USER_TYPES.find((t) => t === e.target.value) ?? null)
              }
            >
              <option value="" disabled>
                Choose a type
              </option>
              {BULK_USER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {toSentenceCase(t)}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Field.Root>
        {plan && to && (
          <Flex direction="column" gap={1} fontSize="sm" aria-live="polite">
            {changeGroups(plan, to).map(({ from, count, demotes }) => (
              <Text key={from} color={demotes ? "fg.warning" : undefined}>
                {formatCount(count)} {toSentenceCase(from)} →{" "}
                {toSentenceCase(to)}
                {demotes && ` (loses ${from} access)`}
              </Text>
            ))}
            {plan.changes.length === 0 && (
              <Text>Nobody here needs this change.</Text>
            )}
            {plan.unchanged > 0 && (
              <Text color="fg.muted">
                {formatCount(plan.unchanged)} already {toSentenceCase(to)}, left
                as they are.
              </Text>
            )}
            {plan.leftOut.length > 0 && (
              <Text color="fg.muted">
                {leftOutText(plan.leftOut)} left out: change those one at a
                time.
              </Text>
            )}
          </Flex>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Dialog.ActionTrigger asChild>
          <Button variant="outline">Cancel</Button>
        </Dialog.ActionTrigger>
        <Button
          colorPalette="primary"
          disabled={!plan || plan.changes.length === 0}
          onClick={() => plan && onConfirm(plan.changes)}
        >
          {plan && plan.changes.length > 0
            ? `Change ${usersLabel(plan.changes.length)}`
            : "Change users"}
        </Button>
      </Dialog.Footer>
    </>
  );
}

/** Gives every user the filters match one new type, after a summary. */
export function BulkTypeDialog({
  open,
  users,
  onConfirm,
  onClose,
}: {
  open: boolean;
  users: readonly ManagedUser[];
  onConfirm: (changes: TypeChange[]) => void;
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={({ open }) => {
        if (!open) onClose();
      }}
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>
                Change type for {usersLabel(users.length)}
              </Dialog.Title>
            </Dialog.Header>
            <BulkTypeForm users={users} onConfirm={onConfirm} />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
