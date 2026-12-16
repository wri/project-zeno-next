import { useMemo, useState } from "react";
import {
  Button,
  Container,
  Flex,
  Heading,
  Spinner,
  Text,
} from "@chakra-ui/react";
import { BellRingingIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { downloadCsv } from "@/src/shared/lib/csv";
import {
  DEFAULT_PAGE_SIZE,
  nextSort,
  pageOf,
  type PageSize,
} from "@/src/shared/lib/data-table";
import { formatLoadedAt } from "@/src/shared/lib/format-date";
import { todayIso } from "@/src/shared/lib/iso-date";
import { countLabel, formatCount } from "@/src/shared/lib/number-format";
import {
  EmptyState,
  ListStatusBar,
  TablePager,
} from "@/src/shared/ui/data-table";
import { toaster } from "@/src/shared/ui/toaster";
import { useAdminSubscriptions } from "../api/admin-subscriptions";
import {
  NO_FILTERS,
  filterSubscriptions,
  hasFilters,
  optionsOf,
  type SubscriptionFilters,
} from "../lib/filter-subscriptions";
import { newPerWeek } from "../lib/new-per-week";
import {
  DEFAULT_SORT,
  firstDirection,
  sortSubscriptions,
  type SortKey,
} from "../lib/sort-subscriptions";
import {
  subscriptionsCsvFilename,
  subscriptionsToCsv,
} from "../lib/subscriptions-csv";
import { summarize } from "../lib/summary";
import { SubscriptionFiltersBar } from "./SubscriptionFiltersBar";
import { SubscriptionsTable } from "./SubscriptionsTable";
import { SubscriptionSummaryTiles } from "./SubscriptionSummaryTiles";

const subscriptionsLabel = (n: number) => countLabel(n, "subscription");

/** The superuser Active Subscriptions page: every alert email subscription. */
export function AlertSubscribersScreen() {
  const list = useAdminSubscriptions();

  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);

  const subscriptions = list.data;
  const filteredRows = useMemo(
    () => (subscriptions ? filterSubscriptions(subscriptions, filters) : []),
    [subscriptions, filters]
  );
  const matches = useMemo(
    () => sortSubscriptions(filteredRows, sort),
    [filteredRows, sort]
  );
  const summary = useMemo(() => summarize(filteredRows), [filteredRows]);
  // The weeks run from "Subscribed from" (or the last few weeks) to today,
  // or to the "Subscribed to" day when it is earlier.
  const weeks = useMemo(() => {
    const today = todayIso();
    const { subscribedFrom: from, subscribedTo: to } = filters;
    return newPerWeek(filteredRows, {
      from,
      until: to !== null && to < today ? to : today,
    });
  }, [filteredRows, filters]);
  // The choices come from the rows, so a value the backend adds is listed.
  const aoiTypeOptions = useMemo(
    () => optionsOf(subscriptions?.map((s) => s.aoiType) ?? []),
    [subscriptions]
  );
  const datasetOptions = useMemo(
    () => optionsOf(subscriptions?.map((s) => s.dataset) ?? []),
    [subscriptions]
  );
  const countryOptions = useMemo(
    () => optionsOf(subscriptions?.flatMap((s) => s.country ?? []) ?? []),
    [subscriptions]
  );
  const shown = pageOf(matches, page, pageSize);
  const filtered = hasFilters(filters);

  const updateFilters = (patch: Partial<SubscriptionFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const clearFilters = () => updateFilters(NO_FILTERS);
  const sortBy = (key: SortKey) => {
    setSort((s) => nextSort(s, key, firstDirection(key)));
    setPage(1);
  };
  const changePageSize = (size: PageSize) => {
    setPageSize(size);
    setPage(1);
  };

  // Every matching row, in the table's order, not only the current page.
  const handleDownload = () => {
    const filename = subscriptionsCsvFilename(filtered);
    try {
      downloadCsv(subscriptionsToCsv(matches), filename);
    } catch (err) {
      toaster.create({
        title: "Download failed",
        description: (err as Error).message || "Could not download CSV.",
        type: "error",
        duration: 5000,
      });
      return;
    }
    toaster.create({
      title: "Download started",
      description: `${subscriptionsLabel(matches.length)}, as loaded at ${formatLoadedAt(list.dataUpdatedAt)}.`,
      type: "success",
      duration: 3000,
    });
  };

  const loading = (
    <Flex alignItems="center" gap={2} color="fg.muted">
      <Spinner size="sm" /> Loading subscriptions…
    </Flex>
  );

  return (
    <Container
      maxW="full"
      py={12}
      display="flex"
      flexDirection="column"
      gap={6}
    >
      <Flex alignItems="center" justifyContent="space-between" gap={4}>
        <Flex alignItems="center" gap={2} color="fg.muted">
          <BellRingingIcon size={24} />
          <Heading as="h1" size="2xl" fontWeight="normal">
            Active Subscriptions
          </Heading>
        </Flex>
        <Button
          size="sm"
          variant="outline"
          onClick={handleDownload}
          disabled={list.isError || matches.length === 0}
        >
          <DownloadSimpleIcon />
          {filtered
            ? `Download ${subscriptionsLabel(matches.length)} (CSV)`
            : "Download CSV"}
        </Button>
      </Flex>

      <SubscriptionFiltersBar
        filters={filters}
        onChange={updateFilters}
        aoiTypeOptions={aoiTypeOptions}
        datasetOptions={datasetOptions}
        countryOptions={countryOptions}
      />

      {list.isPending || (list.isError && list.isFetching) ? (
        loading
      ) : list.isError ? (
        // A failed refetch keeps the old list; don't show it as current.
        <Flex alignItems="center" gap={3}>
          <Text color="fg.error">
            {list.error.message || "Failed to load subscriptions."}
          </Text>
          <Button size="xs" variant="outline" onClick={() => list.refetch()}>
            Try again
          </Button>
        </Flex>
      ) : (
        <Flex direction="column" gap={3}>
          {/* No figures to show for an empty list or no matches. */}
          {matches.length > 0 && (
            <>
              {filtered && (
                <Text fontSize="xs" color="fg.muted">
                  The figures below count the filtered subscriptions only.
                </Text>
              )}
              <SubscriptionSummaryTiles
                summary={summary}
                weeks={weeks}
                lastWeeksOnly={filters.subscribedFrom === null}
              />
            </>
          )}
          <ListStatusBar
            count={
              filtered
                ? `${formatCount(matches.length)} of ${subscriptionsLabel(list.data.length)}`
                : subscriptionsLabel(list.data.length)
            }
            onClearFilters={filtered ? clearFilters : undefined}
            loadedAt={list.dataUpdatedAt}
            isFetching={list.isFetching}
            loading={loading}
            onRefresh={() => list.refetch()}
          />

          {list.data.length === 0 ? (
            <EmptyState message="No one subscribes to alert emails yet." />
          ) : matches.length === 0 ? (
            <EmptyState
              message="No subscriptions match these filters."
              onClearFilters={clearFilters}
            />
          ) : (
            <>
              <SubscriptionsTable
                subscriptions={shown.rows}
                sort={sort}
                onSort={sortBy}
              />
              <TablePager
                first={shown.first}
                last={shown.last}
                total={matches.length}
                page={shown.page}
                lastPage={shown.lastPage}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={changePageSize}
              />
            </>
          )}
        </Flex>
      )}
    </Container>
  );
}
