import { z } from "zod";

/**
 * One row of `GET /api/admin/subscriptions`: a dashboard's area subscribed
 * to alert emails for one dataset. The backend sends every key on every
 * row, never null. It adds `aoi_type` and `dataset` values as alerts grow
 * (VIIRS fires next), so those two parse as any string; the page labels the
 * values it knows. Keys the backend adds later are dropped.
 */
const AdminSubscriptionSchema = z.object({
  subscription_id: z.string(),
  dashboard_id: z.string(),
  user_id: z.string(),
  user_email: z.string(),
  aoi_type: z.string(),
  aoi_id: z.string(),
  dataset: z.string(),
  /**
   * When the subscription started. The backend stores UTC and sends it with
   * no zone ("2026-11-20T14:03:11"); a zone, if it adds one, is read too.
   */
  created_at: z.iso.datetime({ local: true, offset: true }),
});
export type AdminSubscription = z.infer<typeof AdminSubscriptionSchema>;

/** Every email subscription, oldest first, in one response. */
export const AdminSubscriptionsResponseSchema = z.array(
  AdminSubscriptionSchema
);
