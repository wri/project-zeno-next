import { useSyncExternalStore } from "react";

import { queryClient } from "@/src/shared/api/query-client";

import {
  zapDashboardPortSet,
  zapDashboards,
  type ZapDashboard,
} from "../model/dashboard-port";

const subscribe = (onChange: () => void) =>
  queryClient.getQueryCache().subscribe(onChange);

/**
 * The owner of a dashboard, read from the query cache: the dashboard page
 * loads the dashboard, zap only reads it. Undefined while it is not loaded.
 */
export function useZapDashboardOwner(id: string): string | undefined {
  return useSyncExternalStore(subscribe, () =>
    id && zapDashboardPortSet()
      ? queryClient.getQueryData<ZapDashboard>(
          zapDashboards().dashboardKeys.detail(id)
        )?.user_id
      : undefined
  );
}
