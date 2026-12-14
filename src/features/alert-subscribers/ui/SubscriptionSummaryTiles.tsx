import type { ReactNode } from "react";
import { Box, Flex, SimpleGrid, Text, chakra } from "@chakra-ui/react";
import { formatCount } from "@/src/shared/lib/number-format";
import {
  TOP_COUNTRIES,
  type SubscriptionSummary,
  type Tally,
} from "../lib/summary";

const formatAverage = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box borderWidth="1px" borderColor="border" rounded="md" px={3} py={2}>
      <Text fontSize="xs" color="fg.muted">
        {label}
      </Text>
      {children}
    </Box>
  );
}

function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <Tile label={label}>
      <Text fontSize="xl" fontWeight="semibold">
        {value}
      </Text>
      {detail && (
        <Text fontSize="xs" color="fg.muted">
          {detail}
        </Text>
      )}
    </Tile>
  );
}

function TallyTile({
  label,
  tallies,
  empty,
}: {
  label: string;
  tallies: Tally[];
  /** What the tile says when there is nothing to count. */
  empty?: string;
}) {
  return (
    <Tile label={label}>
      {tallies.length === 0 ? (
        <Text fontSize="sm" color="fg.subtle" mt={1}>
          {empty}
        </Text>
      ) : (
        <chakra.ul listStyleType="none" mt={1} fontSize="sm">
          {tallies.map((t) => (
            <Flex as="li" key={t.value} justifyContent="space-between" gap={3}>
              <Text truncate title={t.label}>
                {t.label}
              </Text>
              <Text fontVariantNumeric="tabular-nums" color="fg.muted">
                {formatCount(t.count)}
              </Text>
            </Flex>
          ))}
        </chakra.ul>
      )}
    </Tile>
  );
}

/** The summary figures for the subscriptions the table lists. */
export function SubscriptionSummaryTiles({
  summary,
}: {
  summary: SubscriptionSummary;
}) {
  return (
    <Flex direction="column" gap={3}>
      <SimpleGrid columns={{ base: 2, lg: 4 }} gap={3}>
        <StatTile
          label="Subscriptions"
          value={formatCount(summary.subscriptions)}
          detail="One per dashboard and alert type"
        />
        <StatTile
          label="Subscribers"
          value={formatCount(summary.subscribers)}
          detail={`${formatCount(summary.internalSubscribers)} internal · ${formatCount(summary.externalSubscribers)} external`}
        />
        <StatTile
          label="Subscribed dashboards"
          value={formatCount(summary.dashboards)}
          detail="Dashboards with at least one subscription"
        />
        <StatTile
          label="Subscriptions per subscriber"
          value={formatAverage(summary.averagePerSubscriber)}
          detail={`Average · max ${formatCount(summary.maxPerSubscriber)}`}
        />
      </SimpleGrid>
      <SimpleGrid columns={{ base: 1, md: 3 }} gap={3}>
        <TallyTile
          label="Subscriptions by dataset"
          tallies={summary.byDataset}
        />
        <TallyTile
          label="Subscriptions by area type"
          tallies={summary.byAoiType}
        />
        <TallyTile
          label={`Top ${TOP_COUNTRIES} countries (administrative areas only)`}
          tallies={summary.topCountries}
          empty="No administrative areas"
        />
      </SimpleGrid>
    </Flex>
  );
}
