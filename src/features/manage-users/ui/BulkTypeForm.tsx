import { useState } from "react";
import {
  Button,
  Dialog,
  Field,
  Flex,
  NativeSelect,
  Text,
} from "@chakra-ui/react";
import { toSentenceCase } from "@/src/shared/lib/format-text/format-text";
import { countLabel, formatCount, usersLabel } from "../lib/format";
import type { ManagedUser } from "../lib/managed-user";
import {
  BULK_USER_TYPES,
  changeGroups,
  planBulkChange,
  type BulkUserType,
  type TypeChange,
} from "../lib/type-changes";

/** The body of the change-type dialog; it mounts on each open, so no type starts chosen. */
export function BulkTypeForm({
  users,
  onConfirm,
}: {
  users: readonly ManagedUser[];
  onConfirm: (changes: TypeChange[]) => void;
}) {
  const [to, setTo] = useState<BulkUserType | null>(null);
  const plan = to ? planBulkChange(users, to) : null;
  const n = plan?.changes.length ?? 0;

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
        {plan && (
          <Flex direction="column" gap={1} fontSize="sm" aria-live="polite">
            {changeGroups(plan).map(({ from, count, demotes }) => (
              <Text key={from} color={demotes ? "fg.warning" : undefined}>
                {formatCount(count)} {toSentenceCase(from)} →{" "}
                {toSentenceCase(plan.to)}
                {demotes && ` (loses ${from} access)`}
              </Text>
            ))}
            {n === 0 && <Text>Nobody here needs this change.</Text>}
            {plan.unchanged > 0 && (
              <Text color="fg.muted">
                {formatCount(plan.unchanged)} already {toSentenceCase(plan.to)},
                left as they are.
              </Text>
            )}
            {plan.leftOut.superuser > 0 && (
              <Text color="fg.muted">
                {countLabel(plan.leftOut.superuser, "superuser")} left out:
                change superusers one at a time.
              </Text>
            )}
            {plan.leftOut.machine > 0 && (
              <Text color="fg.muted">
                {countLabel(plan.leftOut.machine, "machine account")} left out:
                they can&apos;t be changed here.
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
          disabled={n === 0}
          onClick={() => plan && onConfirm(plan.changes)}
        >
          {n > 0 ? `Change ${usersLabel(n)}` : "Change users"}
        </Button>
      </Dialog.Footer>
    </>
  );
}
