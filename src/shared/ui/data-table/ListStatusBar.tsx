import type { ReactNode } from "react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { formatLoadedAt } from "@/src/shared/lib/format-date";

/**
 * The line above a loaded list: how many rows match, Clear filters while
 * any filter is on, when the list loaded (or `loading` while it reloads),
 * and Refresh.
 */
export function ListStatusBar({
  count,
  onClearFilters,
  loadedAt,
  isFetching,
  loading,
  onRefresh,
}: {
  /** "12 of 340 users", or "340 users" with no filter on. */
  count: string;
  /** Shows Clear filters; leave it out while no filter is on. */
  onClearFilters?: () => void;
  loadedAt: number;
  isFetching: boolean;
  loading: ReactNode;
  onRefresh: () => void;
}) {
  return (
    <Flex alignItems="center" gap={3} wrap="wrap" fontSize="sm">
      <Text aria-live="polite">{count}</Text>
      {onClearFilters && (
        <Button
          size="xs"
          variant="ghost"
          colorPalette="primary"
          onClick={onClearFilters}
        >
          Clear filters
        </Button>
      )}
      <Box ml="auto" color="fg.muted">
        {isFetching ? (
          loading
        ) : (
          <Text>Loaded at {formatLoadedAt(loadedAt)}</Text>
        )}
      </Box>
      <Button
        size="xs"
        variant="ghost"
        onClick={onRefresh}
        disabled={isFetching}
      >
        <ArrowClockwiseIcon />
        Refresh
      </Button>
    </Flex>
  );
}
