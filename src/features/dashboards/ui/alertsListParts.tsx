import { Box, Button, Flex, Table, Text } from "@chakra-ui/react";

import {
  useMessageText,
  useTranslation,
  type Message,
  type MessageKey,
} from "@/src/shared/lib/i18n";
import type { DateRange } from "@/src/shared/lib/iso-date";
import { isRetryable, type AlertsListError } from "../api/alerts";
import { CustomPeriodPill, pillProps } from "./PeriodPills";

/**
 * The parts the live alert lists share (the integrated alerts list and the
 * fire alerts list): the failure notice, the period chips, the table's
 * cells, the NEW badge and a headline figure. Each list composes them inside
 * `AlertsListFrame`.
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

/**
 * The period chips of the toolbar: the presets in `presetKeys`' order, the
 * first the new alerts (with the NEW dot while chosen), then Custom, its
 * dates kept inside `bounds`. Held disabled until the first list arrives.
 */
export function PeriodChips<Preset extends string>({
  chip,
  presetKeys,
  ready,
  custom,
  bounds,
  onChip,
  onCustomChange,
}: {
  chip: Preset | "custom";
  /** Each preset chip's label, in the toolbar's order. */
  presetKeys: Record<Preset, MessageKey>;
  ready: boolean;
  /** The committed custom range, once the Custom pill has been opened. */
  custom?: DateRange;
  /** The first and last day a custom range may cover, once a list has arrived. */
  bounds?: DateRange;
  onChip: (chip: Preset | "custom") => void;
  onCustomChange: (range: DateRange) => void;
}) {
  const { t } = useTranslation();
  const presets = Object.keys(presetKeys) as Preset[];
  return (
    <>
      {presets.map((value, index) => {
        const selected = chip === value;
        return (
          <Button
            key={value}
            {...pillProps(selected)}
            aria-pressed={selected}
            disabled={!ready}
            onClick={() => onChip(value)}
          >
            {index === 0 && selected && (
              <Box
                as="span"
                boxSize="6px"
                rounded="full"
                bg="white"
                aria-hidden
              />
            )}
            {t(presetKeys[value])}
          </Button>
        );
      })}
      <CustomPeriodPill
        selected={chip === "custom"}
        disabled={!ready}
        custom={ready ? custom : undefined}
        bounds={bounds}
        onOpen={() => onChip("custom")}
        onChange={onCustomChange}
      />
    </>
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

/** The design's NEW pill: red on a pale red ground, with a dot. */
export function NewBadge() {
  const { t } = useTranslation();
  return (
    <Flex
      as="span"
      display="inline-flex"
      align="center"
      gap="4px"
      px="6px"
      py="2px"
      rounded="full"
      bg="#FEF2F2"
      border="1px solid"
      borderColor="#F8BABA"
      color="#B91C1C"
      fontFamily="mono"
      fontSize="10px"
      fontWeight="medium"
      lineHeight="14px"
    >
      <Box as="span" boxSize="6px" rounded="full" bg="#B91C1C" aria-hidden />
      {t("dashboards.alertsList.newBadge")}
    </Flex>
  );
}

/** One figure of a headline, as `Kpi` draws it. */
export interface KpiFigure {
  name: string;
  /** Already formatted. */
  value: string;
  /** What the figure counts, beside it. */
  label: string;
  /** The period it covers, in mono beneath. */
  period: string;
}

/**
 * One figure of a headline (the design's "KPI"): the figure large, what it
 * counts beside it, and the period it covers beneath. The `new` tone is red
 * with the NEW dot (the new alerts); `since` is the title blue.
 */
function Kpi({
  name,
  value,
  label,
  period,
  tone,
  ...rest
}: KpiFigure & {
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

/** The headline over a list: the new alerts' figure, a divider and the 30 days' figure. */
export function HeadlineFigures({
  latest,
  since,
}: {
  latest: KpiFigure;
  since: KpiFigure;
}) {
  return (
    <Flex py="4px" align="stretch" wrap="wrap" rowGap="8px">
      <Kpi {...latest} tone="new" pr="24px" />
      <Box w="1px" bg="#DDE2F5" aria-hidden />
      <Kpi {...since} tone="since" px="24px" />
    </Flex>
  );
}
