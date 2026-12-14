import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/src/shared/api/api-client";
import { responseError } from "@/src/shared/api/response-error";
import { toAlertSubscription } from "../lib/alert-subscription";
import {
  AdminSubscriptionsResponseSchema,
  type AdminSubscription,
} from "./schemas";

/** Every email subscription; superusers only (403 for anyone else). */
export async function fetchAdminSubscriptions(
  signal?: AbortSignal
): Promise<AdminSubscription[]> {
  const res = await apiFetch("/api/admin/subscriptions", { signal });
  if (!res.ok) throw await responseError(res);
  return AdminSubscriptionsResponseSchema.parse(await res.json());
}

// Module-level, so the mapped list is kept until the cached list changes.
const toAlertSubscriptions = (rows: AdminSubscription[]) =>
  rows.map(toAlertSubscription);

export function useAdminSubscriptions() {
  return useQuery({
    queryKey: ["adminSubscriptions"],
    queryFn: ({ signal }) => fetchAdminSubscriptions(signal),
    select: toAlertSubscriptions,
    // The whole list in one request; Refresh reloads it on demand.
    staleTime: 5 * 60_000,
  });
}
