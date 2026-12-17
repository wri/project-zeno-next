import { Box, Flex, Skeleton, Text } from "@chakra-ui/react";

import type { DateRange } from "@/src/shared/lib/iso-date";

import { TWO_COLUMN_QUERY } from "./gridLayout";
import { FailureNotice, type AlertsFailure } from "./alertsListParts";
import { ListPager } from "./ListPager";

/**
 * What a live alert list's pane has to show, settled once by its container:
 * what the frame needs, plus for rows the period they cover and the first and
 * last day a custom range may reach.
 */
export type AlertsListView =
  | { kind: "loading" }
  | { kind: "error"; failure: AlertsFailure }
  | {
      kind: "ready";
      /** The period the rows cover. */
      range: DateRange;
      /** The first and last day a custom range may cover. */
      bounds: DateRange;
      failure?: AlertsFailure;
    };

/**
 * The white card both live alert lists draw (the integrated alerts list
 * and the fire alerts list): the caption, the headline, the filter
 * toolbar, an explainer and a failure above the rows, then the table with
 * its footer beside the map pane (under it when the card is single or the
 * grid narrow), and the actions row. Each list brings its own pieces as
 * slots; the frame owns the layout and the loading, failure and empty
 * states. Presentational: nothing here fetches.
 */
export default function AlertsListFrame({
  state,
  caption,
  headline,
  toolbar,
  explainer,
  isFetching,
  isEmpty,
  emptyText,
  loadingLabel,
  table,
  footer,
  mapPane,
  sideBySide,
  actions,
  onRetry,
}: {
  state: AlertsListView;
  caption: React.ReactNode;
  /** The figures over the list, once a list has arrived; a skeleton stands in while the first loads. */
  headline?: React.ReactNode;
  /** The filter controls, in one wrapping row. */
  toolbar: React.ReactNode;
  /** The line under the toolbar: the period on show and how to read the table. */
  explainer?: string;
  /** A refetch in flight behind rows already on show: the table dims. */
  isFetching: boolean;
  /** No rows to show for a ready list: `emptyText` replaces the table. */
  isEmpty: boolean;
  emptyText: string;
  /** Names the loading skeleton for screen readers. */
  loadingLabel: string;
  table: React.ReactNode;
  /** The footer under a ready list: its summary, and a pager when `paging` has more than one page. */
  footer?: {
    summary: React.ReactNode;
    paging?: {
      page: number;
      totalPages: number;
      onPage: (page: number) => void;
    };
  };
  /** The map pane, placed beside the table. */
  mapPane: React.ReactNode;
  /** Whether the map may sit beside the table (a full-width card); it still stacks in a narrow grid. */
  sideBySide: boolean;
  /** The actions under a ready list, such as a download menu. */
  actions?: React.ReactNode;
  onRetry: () => void;
}) {
  const ready = state.kind === "ready";
  return (
    <Flex
      direction="column"
      gap="12px"
      p="12px"
      bg="white"
      borderWidth="1px"
      borderColor="#DDE2F5"
      borderRadius="sm"
      minW={0}
    >
      {caption}

      {headline ??
        (state.kind === "loading" && (
          <Flex py="4px" gap="24px" aria-hidden>
            <Skeleton h="50px" w="180px" />
            <Skeleton h="50px" w="260px" />
          </Flex>
        ))}

      <Flex gap="6px" align="center" wrap="wrap">
        {toolbar}
      </Flex>

      {explainer && (
        <Text fontSize="12px" lineHeight="16px" color="#565E7B">
          {explainer}
        </Text>
      )}

      {state.kind === "ready" && state.failure && (
        <FailureNotice failure={state.failure} onRetry={onRetry} />
      )}

      {/* The table and the map: side by side across a full-width card in a
          two-column grid, stacked otherwise. The map column takes the
          table's height beside it and a height of its own beneath it. */}
      <Flex
        direction="column"
        gap="16px"
        align="stretch"
        css={
          sideBySide
            ? { [TWO_COLUMN_QUERY]: { flexDirection: "row" } }
            : undefined
        }
      >
        <Flex direction="column" gap="12px" flex="1 1 0" minW={0}>
          {state.kind === "loading" ? (
            <Flex direction="column" gap="8px" aria-label={loadingLabel}>
              <Skeleton h="14px" w="60%" />
              <Skeleton h="14px" w="90%" />
              <Skeleton h="14px" w="80%" />
            </Flex>
          ) : state.kind === "error" ? (
            <FailureNotice failure={state.failure} onRetry={onRetry} />
          ) : isEmpty ? (
            <Text fontSize="14px" color="fg.muted" py="8px">
              {emptyText}
            </Text>
          ) : (
            <Box
              overflowX="auto"
              opacity={isFetching ? 0.6 : 1}
              aria-busy={isFetching}
              transition="opacity 0.15s ease"
            >
              {table}
            </Box>
          )}

          {ready && footer && (
            <Flex align="center" justify="space-between" gap="8px" wrap="wrap">
              <Text fontSize="12px" lineHeight="16px" color="#565E7B">
                {footer.summary}
              </Text>
              {footer.paging && footer.paging.totalPages > 1 && (
                <ListPager {...footer.paging} />
              )}
            </Flex>
          )}
        </Flex>

        <Box
          flex="1 1 0"
          minW={0}
          h={{ base: "280px", md: "360px" }}
          css={
            sideBySide ? { [TWO_COLUMN_QUERY]: { height: "auto" } } : undefined
          }
        >
          {mapPane}
        </Box>
      </Flex>

      {ready && actions && (
        <Flex gap="8px" align="center">
          {actions}
        </Flex>
      )}
    </Flex>
  );
}
