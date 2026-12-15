import { Box, Table, chakra } from "@chakra-ui/react";
import {
  CaretDownIcon,
  CaretUpDownIcon,
  CaretUpIcon,
} from "@phosphor-icons/react";
import type { Sort } from "@/src/shared/lib/data-table";

/** A column header that sorts the table by `sortKey` when clicked. */
export function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: K;
  sort: Sort<K>;
  onSort: (key: K) => void;
}) {
  const active = sort.key === sortKey;
  const ascending = sort.direction === "asc";
  return (
    <Table.ColumnHeader
      aria-sort={active ? (ascending ? "ascending" : "descending") : "none"}
    >
      <chakra.button
        type="button"
        display="inline-flex"
        alignItems="center"
        gap={1}
        cursor="pointer"
        color="inherit"
        fontWeight="inherit"
        _hover={{ color: "fg" }}
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "primary.focusRing",
          outlineOffset: "1px",
          borderRadius: "xs",
        }}
        onClick={() => onSort(sortKey)}
      >
        {label}
        {active ? (
          ascending ? (
            <CaretUpIcon size={12} />
          ) : (
            <CaretDownIcon size={12} />
          )
        ) : (
          <Box as="span" color="fg.subtle" aria-hidden="true">
            <CaretUpDownIcon size={12} />
          </Box>
        )}
      </chakra.button>
    </Table.ColumnHeader>
  );
}
