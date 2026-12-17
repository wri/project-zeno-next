import { Badge, Flex, Link as ChakraLink, Table, Text } from "@chakra-ui/react";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { AUDIENCE_LABELS } from "@/src/entities/user";
import type { Sort } from "@/src/shared/lib/data-table";
import { Link } from "@/src/shared/lib/router";
import { SortHeader } from "@/src/shared/ui/data-table";
import type { AlertSubscription } from "../model/alert-subscription";
import { formatDay, formatUtcTime } from "../lib/format-day";
import type { SortKey } from "../lib/sort-subscriptions";

const NONE = (
  <Text as="span" color="fg.subtle">
    —
  </Text>
);

// Enough of a UUID to tell dashboards apart; the full ID is on hover.
const SHORT_ID_LENGTH = 8;

export function SubscriptionsTable({
  subscriptions,
  sort,
  onSort,
}: {
  subscriptions: AlertSubscription[];
  sort: Sort<SortKey>;
  onSort: (key: SortKey) => void;
}) {
  return (
    <Table.ScrollArea borderWidth="1px" borderColor="border" rounded="md">
      <Table.Root
        aria-label="Alert subscriptions"
        size="sm"
        interactive
        minW="3xl"
        css={{ "& th, & td": { whiteSpace: "nowrap" } }}
      >
        <Table.Header bg="bg.subtle">
          <Table.Row>
            <SortHeader
              label="Email"
              sortKey="email"
              sort={sort}
              onSort={onSort}
            />
            <Table.ColumnHeader>Dashboard</Table.ColumnHeader>
            <SortHeader
              label="Area type"
              sortKey="aoiType"
              sort={sort}
              onSort={onSort}
            />
            <Table.ColumnHeader>Area ID</Table.ColumnHeader>
            <Table.ColumnHeader>Country</Table.ColumnHeader>
            <SortHeader
              label="Dataset"
              sortKey="dataset"
              sort={sort}
              onSort={onSort}
            />
            <SortHeader
              label="Subscribed"
              sortKey="subscribed"
              sort={sort}
              onSort={onSort}
            />
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {subscriptions.map((s) => {
            const shortId = s.dashboardId.slice(0, SHORT_ID_LENGTH);
            return (
              <Table.Row key={s.id}>
                {/* Takes the width the other columns leave, and truncates. */}
                <Table.Cell w="full" maxW="0">
                  <Flex alignItems="center" gap={1.5}>
                    <Text fontWeight="medium" truncate title={s.email}>
                      {s.email}
                    </Text>
                    {s.audience === "internal" && (
                      <Badge size="sm" colorPalette="primary" flexShrink={0}>
                        {AUDIENCE_LABELS.internal}
                      </Badge>
                    )}
                  </Flex>
                </Table.Cell>
                <Table.Cell>
                  <ChakraLink asChild color="primary.solid" fontFamily="mono">
                    <Link
                      href={`/dashboards/${s.dashboardId}`}
                      target="_blank"
                      title={s.dashboardId}
                      aria-label={`Dashboard ${shortId} (opens in a new tab)`}
                    >
                      {shortId}
                      <ArrowSquareOutIcon
                        size={12}
                        aria-hidden
                        style={{ display: "inline", marginLeft: 4 }}
                      />
                    </Link>
                  </ChakraLink>
                </Table.Cell>
                <Table.Cell>{s.aoiType.label}</Table.Cell>
                <Table.Cell>
                  <Text fontFamily="mono" truncate maxW="48" title={s.aoiId}>
                    {s.aoiId}
                  </Text>
                </Table.Cell>
                <Table.Cell>{s.country?.value ?? NONE}</Table.Cell>
                <Table.Cell>{s.dataset.label}</Table.Cell>
                <Table.Cell
                  fontVariantNumeric="tabular-nums"
                  title={formatUtcTime(s.subscribedAt)}
                >
                  {formatDay(s.subscribedOn)}
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>
    </Table.ScrollArea>
  );
}
