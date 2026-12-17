import { useMemo, useState } from "react";
import type { TableRow } from "@/src/entities/insight";
import { toSentenceCase } from "@/src/shared/lib/format-text/format-text";
import { useTranslation } from "@/src/shared/lib/i18n";
import { formatNumber } from "@/src/shared/lib/number-format";
import {
  Badge,
  Box,
  Button,
  chakra,
  Flex,
  Table,
  Text,
} from "@chakra-ui/react";
import {
  CaretUpIcon,
  CaretDownIcon,
  CaretUpDownIcon,
} from "@phosphor-icons/react";

const DEFAULT_PAGE_SIZE = 10;

/**
 * Slice for the current page. `pageSize: Infinity` disables paging, for
 * fixed-size tables (e.g. a hierarchy) that must read as one unit.
 */
export function paginateRows<T>(
  rows: T[],
  page: number,
  pageSize: number = DEFAULT_PAGE_SIZE
): {
  pageRows: T[];
  /** Index of the first page row within `rows` (0 when not paginating). */
  startIndex: number;
  totalPages: number;
  needsPagination: boolean;
} {
  const needsPagination = rows.length > pageSize;
  // Only multiply by pageSize when paging: `0 * Infinity` is NaN.
  const startIndex = needsPagination ? page * pageSize : 0;
  return {
    pageRows: needsPagination
      ? rows.slice(startIndex, startIndex + pageSize)
      : rows,
    startIndex,
    totalPages: needsPagination ? Math.ceil(rows.length / pageSize) : 1,
    needsPagination,
  };
}

/** A column of years: "year", "tree_cover_loss_year", but not a rate per year. */
export const isYearColumn = (key: string): boolean =>
  /(^|_)year$/i.test(key) && !/per_year$/i.test(key);

/** Column list after applying an optional preferred order and hidden set. */
export function resolveTableColumns(
  allHeaders: string[],
  columnOrder?: string[],
  hiddenColumns?: string[]
): string[] {
  const hidden = new Set(hiddenColumns);
  return (
    columnOrder
      ? [
          ...columnOrder.filter((key) => allHeaders.includes(key)),
          ...allHeaders.filter((key) => !columnOrder.includes(key)),
        ]
      : allHeaders
  ).filter((key) => !hidden.has(key));
}

interface TableWidgetProps {
  data: TableRow[];
  caption?: string;
  /**
   * Preferred column order (exact key match). Columns not listed keep their
   * original relative order, appended after the ones named here. Generic
   * default (no prop) is `Object.keys(data[0])`, unchanged for every other
   * table.
   */
  columnOrder?: string[];
  /** Columns to omit entirely (exact key match), e.g. internal id fields. */
  hiddenColumns?: string[];
  /** Row predicate for emphasis, e.g. a hierarchy's root/total row. */
  boldRowWhen?: (row: TableRow) => boolean;
  /** Columns to render bold (exact key match), e.g. a derived net/total column. */
  boldColumns?: string[];
  /** Rows per page (default 10). `Infinity` renders every row, no paging. */
  pageSize?: number;
  /**
   * Lets the column headers wrap, so the table fits its column instead of
   * relying on a horizontal scroll (paper has none).
   */
  wrap?: boolean;
  /** A column's header, in place of its key made readable. */
  columnLabel?: (column: string) => string | undefined;
  /** A cell's text, for a column whose values the app names itself. */
  cellText?: (row: TableRow, column: string) => string | undefined;
}

type SortDir = "asc" | "desc" | null;

export default function TableWidget({
  data,
  caption,
  columnOrder,
  hiddenColumns,
  boldRowWhen,
  boldColumns,
  pageSize = DEFAULT_PAGE_SIZE,
  wrap = false,
  columnLabel,
  cellText,
}: TableWidgetProps) {
  const { t } = useTranslation();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>(null);
  const [page, setPage] = useState(0);

  const sortedData = useMemo(() => {
    if (!data || data.length === 0) return [];
    if (!sortKey || !sortDir) return data;
    return [...data].sort((a, b) => {
      const aVal = a[sortKey];
      const bVal = b[sortKey];
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      const cmp =
        typeof aVal === "number" && typeof bVal === "number"
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal));
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data, sortKey, sortDir]);

  if (!data || data.length === 0) return null;

  const allHeaders = Object.keys(data[0]);
  const headers = resolveTableColumns(allHeaders, columnOrder, hiddenColumns);

  // Right-align a column when every non-null value in it is numeric, so
  // magnitudes line up digit-for-digit (paired with tabular-nums below).
  const numericColumns = new Set(
    headers.filter((key) =>
      data.every((row) => row[key] == null || typeof row[key] === "number")
    )
  );

  // Helper function to format numeric values. Years are ordinary data, not
  // magnitudes — a thousands separator ("2,017") would misread as a value.
  const formatValue = (
    value: string | number | boolean,
    key: string
  ): string | number | boolean => {
    if (isYearColumn(key)) return value;
    return typeof value === "number" ? formatNumber(value) : value;
  };

  const headerText = (key: string) => columnLabel?.(key) ?? toSentenceCase(key);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      // Cycle: asc → desc → none
      if (sortDir === "asc") setSortDir("desc");
      else if (sortDir === "desc") {
        setSortKey(null);
        setSortDir(null);
      }
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(0);
  };

  const {
    pageRows: pageData,
    startIndex,
    totalPages,
    needsPagination,
  } = paginateRows(sortedData, page, pageSize);

  return (
    <Box>
      <Table.Root
        variant="line"
        striped
        bg="transparent"
        size="sm"
        aria-label={caption || t("analysis.table.label")}
      >
        {caption && (
          <Table.Caption
            textAlign="left"
            mt={0}
            mb={2}
            fontSize="xs"
            color="fg.muted"
            css={{ captionSide: "top" }}
          >
            {caption}
          </Table.Caption>
        )}
        <Table.Header>
          <Table.Row>
            {headers.map((key: string) => (
              <Table.ColumnHeader
                key={key}
                color="neutral.500"
                fontWeight="normal"
                whiteSpace={wrap ? "normal" : "pre"}
                scope="col"
                textAlign={numericColumns.has(key) ? "end" : undefined}
                aria-sort={
                  sortKey === key
                    ? sortDir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
              >
                <chakra.button
                  type="button"
                  display="inline-flex"
                  alignItems="center"
                  gap={1}
                  cursor="pointer"
                  color="inherit"
                  onClick={() => handleSort(key)}
                  _hover={{ color: "fg" }}
                  _focusVisible={{
                    outline: "2px solid",
                    outlineColor: "primary.focusRing",
                    outlineOffset: "1px",
                    borderRadius: "xs",
                  }}
                  aria-label={t("analysis.table.sortBy", {
                    column: headerText(key),
                  })}
                >
                  {headerText(key)}
                  {sortKey === key ? (
                    sortDir === "asc" ? (
                      <CaretUpIcon size={12} />
                    ) : (
                      <CaretDownIcon size={12} />
                    )
                  ) : (
                    <Box as="span" color="neutral.400" aria-hidden="true">
                      <CaretUpDownIcon size={12} />
                    </Box>
                  )}
                </chakra.button>
              </Table.ColumnHeader>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {pageData.map((row: TableRow, rowIndex: number) => {
            const isBoldRow = boldRowWhen?.(row) ?? false;
            return (
              <Table.Row key={startIndex + rowIndex} bg="transparent">
                {headers.map((key: string, cellIndex: number) => {
                  const value = row[key];

                  const isRankKey = key.toLowerCase() === "rank";
                  // Years are ordinary data, not ranks — don't badge them.
                  const isFirstNumericColumn =
                    cellIndex === 0 &&
                    typeof value === "number" &&
                    !isYearColumn(key);

                  if (isRankKey || isFirstNumericColumn) {
                    return (
                      <Table.Cell key={key} textAlign="center">
                        <Badge
                          colorPalette="primary"
                          px={2}
                          py={1}
                          borderRadius="full"
                          variant="solid"
                        >
                          {formatValue(value, key)}
                        </Badge>
                      </Table.Cell>
                    );
                  }
                  return (
                    <Table.Cell
                      key={key}
                      textAlign={numericColumns.has(key) ? "end" : undefined}
                      css={{
                        "&:nth-child(2)": { fontWeight: "medium" },
                        fontVariantNumeric: "tabular-nums",
                      }}
                      fontWeight={
                        isBoldRow
                          ? "bold"
                          : boldColumns?.includes(key)
                            ? "medium"
                            : undefined
                      }
                    >
                      {cellText?.(row, key) ?? formatValue(value, key)}
                    </Table.Cell>
                  );
                })}
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>
      {needsPagination && (
        <Flex align="center" justify="space-between" mt={2} px={1}>
          <Text fontSize="xs" color="fg.muted">
            {t("analysis.table.range", {
              from: formatNumber(startIndex + 1),
              to: formatNumber(
                Math.min(startIndex + pageSize, sortedData.length)
              ),
              total: formatNumber(sortedData.length),
            })}
          </Text>
          <Flex gap={1}>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
            >
              {t("analysis.table.previous")}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
            >
              {t("analysis.table.next")}
            </Button>
          </Flex>
        </Flex>
      )}
    </Box>
  );
}
