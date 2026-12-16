import type { Audience } from "@/src/entities/user";
import type { Option } from "@/src/shared/lib/data-table";

/** An alert subscription as the page shows, filters, sorts and counts it. */
export interface AlertSubscription {
  id: string;
  dashboardId: string;
  userId: string;
  email: string;
  audience: Audience;
  /** The backend's area type and the label the page shows for it. */
  aoiType: Option;
  aoiId: string;
  /**
   * The country of an administrative area, as its ISO3 code (value and label
   * alike until the page names countries); absent for other areas.
   */
  country?: Option;
  /** The alerts dataset and the label the page shows for it. */
  dataset: Option;
  /** When it started, as an ISO UTC instant ("2026-11-20T14:03:11.000Z"). */
  subscribedAt: string;
  /** The UTC day it started, `yyyy-MM-dd`: what the page shows and counts. */
  subscribedOn: string;
}
