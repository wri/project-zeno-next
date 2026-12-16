import { Field, Flex, Input } from "@chakra-ui/react";
import { AUDIENCE_OPTIONS } from "@/src/entities/user";
import type { Option } from "@/src/shared/lib/data-table";
import { FilterSelect } from "@/src/shared/ui/data-table";
import type { SubscriptionFilters } from "../lib/filter-subscriptions";

export function SubscriptionFiltersBar({
  filters,
  onChange,
  aoiTypeOptions,
  datasetOptions,
  countryOptions,
}: {
  filters: SubscriptionFilters;
  onChange: (patch: Partial<SubscriptionFilters>) => void;
  aoiTypeOptions: Option[];
  datasetOptions: Option[];
  countryOptions: Option[];
}) {
  return (
    <Flex gap={3} wrap="wrap" alignItems="flex-end" role="search">
      <Field.Root id="subscription-search" width="64">
        <Field.Label fontSize="xs">Search</Field.Label>
        <Input
          size="sm"
          type="search"
          placeholder="Email, user ID, area ID or dashboard ID"
          value={filters.query}
          onChange={(e) => onChange({ query: e.target.value })}
        />
      </Field.Root>
      <FilterSelect
        id="subscription-audience"
        label="Internal or external"
        anyLabel="All subscribers"
        options={AUDIENCE_OPTIONS}
        value={filters.audience}
        onChange={(audience) => onChange({ audience })}
      />
      <FilterSelect
        id="subscription-area-type"
        label="Area type"
        anyLabel="All area types"
        options={aoiTypeOptions}
        value={filters.aoiType}
        onChange={(aoiType) => onChange({ aoiType })}
      />
      <FilterSelect
        id="subscription-country"
        label="Country"
        anyLabel="All countries"
        options={countryOptions}
        value={filters.country}
        onChange={(country) => onChange({ country })}
      />
      <FilterSelect
        id="subscription-dataset"
        label="Dataset"
        anyLabel="All datasets"
        options={datasetOptions}
        value={filters.dataset}
        onChange={(dataset) => onChange({ dataset })}
      />
      <Field.Root id="subscribed-from" width="auto">
        <Field.Label fontSize="xs">Subscribed from</Field.Label>
        <Input
          size="sm"
          type="date"
          max={filters.subscribedTo ?? undefined}
          value={filters.subscribedFrom ?? ""}
          onChange={(e) => onChange({ subscribedFrom: e.target.value || null })}
        />
      </Field.Root>
      <Field.Root id="subscribed-to" width="auto">
        <Field.Label fontSize="xs">Subscribed to</Field.Label>
        <Input
          size="sm"
          type="date"
          min={filters.subscribedFrom ?? undefined}
          value={filters.subscribedTo ?? ""}
          onChange={(e) => onChange({ subscribedTo: e.target.value || null })}
        />
      </Field.Root>
    </Flex>
  );
}
