import { Button, Flex, Text } from "@chakra-ui/react";

/** A bordered message for a list with nothing to show, with an optional way to clear filters. */
export function EmptyState({
  message,
  onClearFilters,
}: {
  message: string;
  onClearFilters?: () => void;
}) {
  return (
    <Flex
      direction="column"
      alignItems="center"
      gap={2}
      py={10}
      borderWidth="1px"
      borderColor="border"
      rounded="md"
      color="fg.muted"
    >
      <Text>{message}</Text>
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
    </Flex>
  );
}
