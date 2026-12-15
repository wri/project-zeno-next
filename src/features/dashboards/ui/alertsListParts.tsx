import { Box, Button, Flex, Table, Text } from "@chakra-ui/react";

import {
  useMessageText,
  useTranslation,
  type Message,
} from "@/src/shared/lib/i18n";
import { isRetryable, type AlertsListError } from "../api/alerts";

/**
 * The parts the live alert lists share (the integrated alerts list and the
 * fire alerts list): the failure notice, the table's cells and a headline
 * figure. Each list composes them inside `AlertsListFrame`.
 */

/** A failed fetch, as the pane words it. */
export type AlertsFailure = Pick<AlertsListError, "kind" | "detail">;

/**
 * The sentence for a failure: the backend's own for a refused request or a
 * failed job (a 422 or 502 `detail`), a sign-in prompt, else the generic
 * line.
 */
function failureMessage(failure: AlertsFailure): Message | string {
  if (failure.detail) return failure.detail;
  return {
    key:
      failure.kind === "unauthenticated"
        ? "dashboards.alertsList.signIn"
        : "dashboards.alertsList.loadFailed",
  };
}

/** A failure and, when a retry can help, the button for it. */
export function FailureNotice({
  failure,
  onRetry,
}: {
  failure: AlertsFailure;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const text = useMessageText();
  const message = failureMessage(failure);
  return (
    <Flex
      role="alert"
      align="center"
      gap="8px"
      wrap="wrap"
      px="8px"
      py="6px"
      bg="#FEF2F2"
      borderWidth="1px"
      borderColor="#F8BABA"
      borderRadius="sm"
    >
      <Text flex="1" minW={0} fontSize="12px" color="fg">
        {typeof message === "string" ? message : text(message)}
      </Text>
      {isRetryable(failure.kind) && (
        <Button size="xs" variant="outline" bg="white" onClick={onRetry}>
          {t("dashboards.alertsList.retry")}
        </Button>
      )}
    </Flex>
  );
}

export function HeaderCell({
  children,
  numeric,
}: {
  children?: React.ReactNode;
  numeric?: boolean;
}) {
  return (
    <Table.ColumnHeader
      scope="col"
      px="8px"
      py="6px"
      fontFamily="mono"
      fontSize="10px"
      fontWeight="normal"
      lineHeight="14px"
      color="#565E7B"
      textTransform="uppercase"
      whiteSpace="nowrap"
      borderColor="#EEF0F7"
      textAlign={numeric ? "end" : undefined}
    >
      {children}
    </Table.ColumnHeader>
  );
}

export function BodyCell({
  children,
  numeric,
  ...rest
}: {
  children?: React.ReactNode;
  numeric?: boolean;
} & React.ComponentProps<typeof Table.Cell>) {
  return (
    <Table.Cell
      px="8px"
      py="7px"
      fontSize="12px"
      borderColor="#EEF0F7"
      whiteSpace={numeric ? undefined : "nowrap"}
      textAlign={numeric ? "end" : undefined}
      css={numeric ? { fontVariantNumeric: "tabular-nums" } : undefined}
      {...rest}
    >
      {children}
    </Table.Cell>
  );
}

/**
 * One figure of a headline (the design's "KPI"): the figure large, already
 * formatted, what it counts beside it, and the period it covers in mono
 * beneath. The `new` tone is red with the NEW dot (the integrated alerts'
 * new week); `since` is the title blue.
 */
export function Kpi({
  name,
  value,
  label,
  period,
  tone,
  ...rest
}: {
  name: string;
  value: string;
  label: string;
  period: string;
  tone: "new" | "since";
} & React.ComponentProps<typeof Flex>) {
  return (
    <Flex role="group" aria-label={name} direction="column" gap="2px" {...rest}>
      <Flex align="center" gap="8px">
        {tone === "new" && (
          <Box
            as="span"
            boxSize="8px"
            rounded="full"
            bg="#EF4444"
            aria-hidden
          />
        )}
        <Text
          as="span"
          fontSize="28px"
          lineHeight="34px"
          fontWeight="normal"
          color={tone === "new" ? "#B91C1C" : "#172B7A"}
          css={{ fontVariantNumeric: "tabular-nums" }}
        >
          {value}
        </Text>
        <Text
          as="span"
          fontSize="14px"
          lineHeight="20px"
          fontWeight="medium"
          color="#131619"
        >
          {label}
        </Text>
      </Flex>
      <Text
        fontFamily="mono"
        fontSize="10px"
        lineHeight="14px"
        color="#565E7B"
        whiteSpace="nowrap"
      >
        {period}
      </Text>
    </Flex>
  );
}
