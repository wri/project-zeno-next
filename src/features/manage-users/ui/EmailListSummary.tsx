import { useMemo } from "react";
import { Button, Flex, Text, useClipboard } from "@chakra-ui/react";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { emailsWithoutAccount } from "../lib/email-list";
import { formatCount } from "../lib/format";
import type { ManagedUser } from "../lib/managed-user";

/**
 * How many listed emails have an account, and which do not. Counted against
 * `users`, every loaded user and not the filtered ones: "no account" means
 * none at all.
 */
export function EmailListSummary({
  emails,
  users,
  onClear,
}: {
  emails: string[];
  users: ManagedUser[];
  onClear: () => void;
}) {
  const withoutAccount = useMemo(
    () => emailsWithoutAccount(users, emails),
    [users, emails]
  );
  const found = emails.length - withoutAccount.length;

  const { copy, copied } = useClipboard({
    value: withoutAccount.join("\n"),
    timeout: 2000,
  });

  return (
    <Flex
      direction="column"
      gap={1}
      p={3}
      fontSize="sm"
      borderWidth="1px"
      borderColor="border"
      rounded="md"
      bg="bg.subtle"
    >
      <Flex alignItems="center" gap={3} wrap="wrap">
        <Text>
          Email list: {formatCount(found)} of {formatCount(emails.length)} have
          an account.
        </Text>
        {withoutAccount.length > 0 && (
          <Button size="xs" variant="ghost" onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied
              ? "Copied"
              : `Copy the ${formatCount(withoutAccount.length)} with no account`}
          </Button>
        )}
        <Button
          size="xs"
          variant="ghost"
          colorPalette="primary"
          ml="auto"
          onClick={onClear}
        >
          Clear list
        </Button>
      </Flex>
      {withoutAccount.length > 0 && (
        <Text color="fg.muted" wordBreak="break-all">
          No account: {withoutAccount.join(", ")}
        </Text>
      )}
    </Flex>
  );
}
