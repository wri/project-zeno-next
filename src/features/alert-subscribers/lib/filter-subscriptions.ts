import type { Audience } from "@/src/entities/user";
import type { Option } from "@/src/shared/lib/data-table";
import type { AlertSubscription } from "../model/alert-subscription";

/** Every filter is off at its empty value: "" or null. */
export interface SubscriptionFilters {
  query: string;
  audience: Audience | null;
  /** A backend area type value, such as "admin". */
  aoiType: string | null;
  /** A backend dataset value, such as "integrated_alerts". */
  dataset: string | null;
  /** An ISO3 country code, such as "BRA". Rows without a country never match. */
  country: string | null;
  /** Inclusive `yyyy-MM-dd` bounds on the UTC day the subscription started. */
  subscribedFrom: string | null;
  subscribedTo: string | null;
}

export const NO_FILTERS: SubscriptionFilters = {
  query: "",
  audience: null,
  aoiType: null,
  dataset: null,
  country: null,
  subscribedFrom: null,
  subscribedTo: null,
};

/** True when any filter is set: a non-empty search or a chosen value. */
export const hasFilters = (f: SubscriptionFilters) =>
  Object.values(f).some((v) => v !== null && v.trim() !== "");

/** One option per value, sorted by label: the choices the rows offer. */
export function optionsOf(values: readonly Option[]): Option[] {
  const byValue = new Map(values.map((o) => [o.value, o]));
  return [...byValue.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Search matches email, user ID, area ID or dashboard ID, case-insensitively. */
export function filterSubscriptions(
  subscriptions: readonly AlertSubscription[],
  f: SubscriptionFilters
): AlertSubscription[] {
  const needle = f.query.trim().toLowerCase();
  return subscriptions.filter(
    (s) =>
      (f.audience === null || s.audience === f.audience) &&
      (f.aoiType === null || s.aoiType.value === f.aoiType) &&
      (f.dataset === null || s.dataset.value === f.dataset) &&
      (f.country === null || s.country?.value === f.country) &&
      (f.subscribedFrom === null || s.subscribedOn >= f.subscribedFrom) &&
      (f.subscribedTo === null || s.subscribedOn <= f.subscribedTo) &&
      [s.email, s.userId, s.aoiId, s.dashboardId].some((text) =>
        text.toLowerCase().includes(needle)
      )
  );
}
