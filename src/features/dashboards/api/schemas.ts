import { z } from "zod";

import { DatasetDivergentColorsSchema } from "@/app/schemas/api/datasets/get";

export const DashboardAoiSchema = z.object({
  source: z.string(),
  src_id: z.string(),
  subtype: z.string(),
  name: z.string(),
});

export const DashboardAoiResponseSchema = DashboardAoiSchema.extend({
  id: z.string(),
  position: z.number(),
});

// One chart of a widget's expanded insight (GET /api/dashboards/:id).
// Deliberately lenient — everything the UI doesn't strictly need has a
// default, so a new backend field or a missing one never fails the page.
export const DashboardInsightChartSchema = z.object({
  id: z.string(),
  position: z.number().default(0),
  title: z.string().default(""),
  chart_type: z.string().default("table"),
  x_axis: z.string().default(""),
  y_axis: z.string().default(""),
  series_fields: z.array(z.string()).nullable().optional(),
  // Names the category column of a long-format chart; empty or absent when wide.
  color_field: z.string().nullable().optional(),
  chart_data: z.unknown(),
  // The catalogue dataset a curated chart was computed from; absent on older
  // rows and on AI-generated charts.
  dataset_id: z.number().nullable().optional(),
  // The backend colour registry's colours for this chart: `{}` and null when
  // it has none, absent from an older backend. Colours are cosmetic, so a
  // malformed one drops to the default palette instead of failing the
  // insight (and blanking the card) below.
  color_map: z.record(z.string(), z.string()).optional().catch(undefined),
  series_color: z.string().nullable().optional().catch(undefined),
  divergent_colors: DatasetDivergentColorsSchema.nullable()
    .optional()
    .catch(undefined),
});

export const DashboardInsightSchema = z.object({
  id: z.string(),
  insight_text: z.string().nullable().optional(),
  codeact_parts: z.array(z.unknown()).nullable().optional(),
  charts: z.array(DashboardInsightChartSchema).default([]),
  // Display-only: `toAnalysisInputs` validates it, so a bad one reads as
  // "not recorded" instead of blanking the card.
  analysis_inputs: z.unknown().optional(),
});

export const DashboardWidgetResponseSchema = z.object({
  id: z.string(),
  position: z.number(),
  widget_type: z.string(),
  insight_id: z.string().nullable().optional(),
  // Null (or absent, for a pre-sections backend) means the widget sits in the
  // ungrouped top-level list rendered above the first section.
  section_id: z.string().nullable().optional(),
  config: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
  // A malformed insight payload degrades to the "not available" placeholder
  // (catch → null) rather than failing the whole dashboard parse.
  insight: DashboardInsightSchema.nullable().optional().catch(null),
});

// How an analysis template built a section. Provenance only: the section
// stays editable, so this says how it started, not what it holds now.
export const DashboardSectionTemplateSchema = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown()).default({}),
  start_date: z.string(),
  end_date: z.string(),
  built_at: z.string(),
});

// One flat level of grouping. Widgets carry the back-reference
// (`section_id`); a section never nests inside another.
export const DashboardSectionResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  position: z.number(),
  // The BE emits null for a hand-composed section; a pre-templates backend
  // omits the key. Both settle to null here.
  template: DashboardSectionTemplateSchema.nullable().default(null),
  created_at: z.string(),
});

export const AnalysisTemplateSchema = z.object({
  name: z.string(),
  // Already in the user's language.
  label: z.string(),
  args_schema: z.record(z.string(), z.unknown()).default({}),
  widgets: z.array(z.string()).default([]),
});

export const AnalysisTemplateListSchema = z.array(AnalysisTemplateSchema);

// Sent only to the owner and to superusers. The wire lists the subscribed
// channels per dataset (empty when none is); it settles into a flag here so
// that shape never leaves api/.
const DatasetSubscriptionSchema = z.object({
  channels: z.array(z.string()).default([]),
});
const DashboardSubscriptionsSchema = z
  .object({
    integrated_alerts: DatasetSubscriptionSchema,
    // Absent from a backend that does not know Fires yet.
    viirs: DatasetSubscriptionSchema.default({ channels: [] }),
  })
  .transform(
    ({
      integrated_alerts,
      viirs,
    }): { emailEnabled: boolean; firesEmailEnabled?: boolean } => ({
      emailEnabled: integrated_alerts.channels.includes("email"),
      firesEmailEnabled: viirs.channels.includes("email"),
    })
  );

/** The datasets a dashboard can be subscribed to, as the wire names them. */
export type SubscriptionDataset = "integrated_alerts" | "viirs";

// A dashboard's dataset ids, as `DELETE /api/subscriptions` lists the ones it
// turned off and `PUT` takes them back.
export const DatasetDashboardIdsSchema = z.object({
  integrated_alerts: z.array(z.string()).optional(),
  viirs: z.array(z.string()).optional(),
});
export type DatasetDashboardIds = z.infer<typeof DatasetDashboardIdsSchema>;

// DELETE and PUT /api/subscriptions: the dashboards whose email changed, and
// (PUT only) the requested ones the backend left alone.
export const BulkSubscriptionsResponseSchema = z.object({
  dashboard_ids: z.array(z.string()),
  // The same dashboards per dataset; absent from a backend without Fires.
  datasets: DatasetDashboardIdsSchema.optional(),
  skipped: z.array(z.string()).default([]),
});

export const DashboardResponseSchema = z
  .object({
    id: z.string(),
    user_id: z.string(),
    name: z.string(),
    description: z.string().nullable().optional(),
    is_public: z.boolean(),
    created_at: z.string(),
    updated_at: z.string(),
    aois: z.array(DashboardAoiResponseSchema).default([]),
    // Defaults to [] so a pre-sections backend parses as "no sections".
    sections: z.array(DashboardSectionResponseSchema).default([]),
    // Flat across every container, so `position` alone does NOT give render
    // order — group with `widgetContainers` (model/dashboard-sections).
    widgets: z.array(DashboardWidgetResponseSchema).default([]),
    // Absent for other viewers and from a pre-subscriptions backend. A
    // malformed value hides the email control rather than failing the page.
    subscriptions: DashboardSubscriptionsSchema.optional().catch(undefined),
    // Whether the owner can subscribe to notification emails: the dashboard
    // has an integrated alerts widget. The backend keeps it current as
    // widgets change.
    eligible_for_subscription: z.boolean().catch(false),
    // The same per dataset. Only the Fires part is read here: Integrated
    // alerts stays `eligible_for_subscription`.
    eligibility: z
      .object({ viirs: z.boolean().catch(false) })
      .optional()
      .catch(undefined),
  })
  // Email on a dashboard that is not eligible is never shown as on: a widget
  // removed in between can leave it on in the backend. Settled here so no
  // surface re-checks eligibility.
  .transform(({ eligibility, ...dashboard }) => {
    const fires = eligibility?.viirs ?? false;
    const { subscriptions } = dashboard;
    // The Fires fields are optional in the type so a dashboard built without
    // them (a backend before Fires, a test) still reads as Fires off.
    const settled: typeof dashboard & {
      eligible_for_viirs_subscription?: boolean;
    } = {
      ...dashboard,
      eligible_for_viirs_subscription: fires,
      subscriptions: subscriptions && {
        emailEnabled:
          subscriptions.emailEnabled && dashboard.eligible_for_subscription,
        firesEmailEnabled: !!subscriptions.firesEmailEnabled && fires,
      },
    };
    return settled;
  });

export const DashboardListResponseSchema = z.array(DashboardResponseSchema);

// POST /sections/from-template. `dashboard` carries the insight expansion
// (the same body as GET /api/dashboards/{id}), so it can go straight into the
// detail cache.
export const SectionFromTemplateResponseSchema = z.object({
  section_id: z.string(),
  widget_ids: z.array(z.string()).default([]),
  // Optional widgets the backend left out, e.g. no cloud-free imagery.
  warnings: z.array(z.string()).default([]),
  dashboard: DashboardResponseSchema,
});

export const DashboardCreateRequestSchema = z.object({
  name: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  aois: z.array(DashboardAoiSchema).min(1).max(1),
});

// POST /api/dashboards/alerts-summary. One entry per dashboard the backend
// could assess (an integrated alerts chart and a GADM area). The wire keeps
// the BE's `null` for "could not be fetched" (with the reason in `errors`);
// `lib/alerts-summary` settles it into an explicit state.
export const DashboardAlertsResponseSchema = z.object({
  // Alert area in hectares over the period.
  integrated_alerts: z.number().nullable(),
  errors: z.record(z.string(), z.string()).default({}),
});

export const DashboardAlertsSummaryResponseSchema = z.object({
  // Inclusive ISO dates of the period counted: by default the 7 days ending
  // on the latest alert date, or the latest full Sunday-to-Saturday week when
  // that date is unavailable.
  start_date: z.string(),
  end_date: z.string(),
  dashboards: z.record(z.string(), DashboardAlertsResponseSchema),
});

// POST /api/dashboards/fire-alerts-summary. One entry per dashboard with a fire
// alerts chart or map and a supported area.
export const DashboardFireAlertsSummaryResponseSchema = z.object({
  // Inclusive ISO dates of the 7 days counted; null when nothing was.
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  dashboards: z.record(
    z.string(),
    z.object({
      // High and nominal confidence fire detections; null when not fetched.
      fire_alerts: z.number().nullable(),
      errors: z.record(z.string(), z.string()).default({}),
    })
  ),
});

// GET /v0/land_change/integrated_alerts/latest on the analytics API, not the
// GNW backend; `lib/alerts-summary` reads the release date from `version`.
export const IntegratedAlertsLatestResponseSchema = z.object({
  data: z.object({ alert_date: z.iso.date(), version: z.string() }),
});

export type DashboardFireAlertsSummaryResponse = z.infer<
  typeof DashboardFireAlertsSummaryResponseSchema
>;
export type DashboardAoi = z.infer<typeof DashboardAoiSchema>;
export type Dashboard = z.infer<typeof DashboardResponseSchema>;
export type DashboardWidget = z.infer<typeof DashboardWidgetResponseSchema>;
export type DashboardSection = z.infer<typeof DashboardSectionResponseSchema>;
export type DashboardSectionTemplate = z.infer<
  typeof DashboardSectionTemplateSchema
>;
export type AnalysisTemplate = z.infer<typeof AnalysisTemplateSchema>;
export type SectionFromTemplateResponse = z.infer<
  typeof SectionFromTemplateResponseSchema
>;
export type DashboardInsight = z.infer<typeof DashboardInsightSchema>;
export type DashboardCreateRequest = z.infer<
  typeof DashboardCreateRequestSchema
>;
export type DashboardAlertsSummaryResponse = z.infer<
  typeof DashboardAlertsSummaryResponseSchema
>;
export type IntegratedAlertsLatestResponse = z.infer<
  typeof IntegratedAlertsLatestResponseSchema
>;
