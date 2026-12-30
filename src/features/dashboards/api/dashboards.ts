import {
  AnalysisTemplateListSchema,
  BulkSubscriptionsResponseSchema,
  DashboardAlertsSummaryResponseSchema,
  DashboardCreateRequestSchema,
  DashboardFireAlertsSummaryResponseSchema,
  DashboardListResponseSchema,
  DashboardResponseSchema,
  SectionFromTemplateResponseSchema,
  type AnalysisTemplate,
  type Dashboard,
  type DashboardCreateRequest,
  type DashboardFireAlertsSummaryResponse,
  type DatasetDashboardIds,
  type SectionFromTemplateResponse,
  type SubscriptionDataset,
} from "./schemas";
import type { AoiSearchResult } from "@/src/entities/aoi";
import { readJson } from "./http";
import { apiFetch } from "@/src/shared/api/api-client";
import { toAlertsSummary, type AlertsSummary } from "../lib/alerts-summary";
import { aoiToDashboardCreateRequest } from "../lib/aoi";

export async function listDashboards(): Promise<Dashboard[]> {
  const data = await readJson<unknown>("/api/dashboards", {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  return DashboardListResponseSchema.parse(data);
}

export async function getDashboard(id: string): Promise<Dashboard> {
  const data = await readJson<unknown>(`/api/dashboards/${id}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  return DashboardResponseSchema.parse(data);
}

export async function listAnalysisTemplates(): Promise<AnalysisTemplate[]> {
  const data = await readJson<unknown>("/api/analysis-templates", {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  return AnalysisTemplateListSchema.parse(data);
}

/** The backend rejects a summary request for more ids than this. */
export const ALERTS_SUMMARY_MAX_IDS = 50;

// Integrated alerts over the latest alert week (the backend's default period)
// for the given dashboards, settled into `AlertsSummary`. Which dashboards the
// backend reports is documented on the wire schema. A list past the 50-id cap
// goes out as several requests merged into one. Only the first leaves the
// week to the backend; the rest ask for that week explicitly, because the
// default falls back to the calendar week when the latest-alert-date lookup
// fails, and two requests defaulting separately could each get a different
// week under the one label.
export async function fetchDashboardAlertsSummary(
  dashboardIds: string[]
): Promise<AlertsSummary> {
  if (dashboardIds.length === 0) {
    throw new Error("fetchDashboardAlertsSummary needs at least one id");
  }
  const chunks: string[][] = [];
  for (let i = 0; i < dashboardIds.length; i += ALERTS_SUMMARY_MAX_IDS) {
    chunks.push(dashboardIds.slice(i, i + ALERTS_SUMMARY_MAX_IDS));
  }
  const request = async (
    ids: string[],
    week?: { start_date: string; end_date: string }
  ) => {
    const data = await readJson<unknown>("/api/dashboards/alerts-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dashboard_ids: ids, ...week }),
    });
    return DashboardAlertsSummaryResponseSchema.parse(data);
  };
  const [firstIds, ...restIds] = chunks;
  const first = await request(firstIds);
  const week = { start_date: first.start_date, end_date: first.end_date };
  const rest = await Promise.all(restIds.map((ids) => request(ids, week)));
  return toAlertsSummary({
    ...week,
    dashboards: Object.assign(
      {},
      first.dashboards,
      ...rest.map((r) => r.dashboards)
    ),
  });
}

// VIIRS fire alerts over the week to the latest fire alert date for the given
// dashboards, split at the same cap. Its own request, so that slow or failed
// fires never hold back the integrated alerts. No dates go out, so the chunks
// need not wait for one another.
export async function fetchDashboardFireAlertsSummary(
  dashboardIds: string[]
): Promise<DashboardFireAlertsSummaryResponse> {
  const chunks: string[][] = [];
  for (let i = 0; i < dashboardIds.length; i += ALERTS_SUMMARY_MAX_IDS) {
    chunks.push(dashboardIds.slice(i, i + ALERTS_SUMMARY_MAX_IDS));
  }
  const responses = await Promise.all(
    chunks.map(async (ids) =>
      DashboardFireAlertsSummaryResponseSchema.parse(
        await readJson<unknown>("/api/dashboards/fire-alerts-summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dashboard_ids: ids }),
        })
      )
    )
  );
  // A chunk without fires dashboards has no period.
  const counted = responses.find((response) => response.end_date);
  return {
    start_date: counted?.start_date ?? null,
    end_date: counted?.end_date ?? null,
    dashboards: Object.assign({}, ...responses.map((r) => r.dashboards)),
  };
}

export async function createDashboard(
  payload: DashboardCreateRequest
): Promise<Dashboard> {
  const body = DashboardCreateRequestSchema.parse(payload);
  const data = await readJson<unknown>("/api/dashboards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return DashboardResponseSchema.parse(data);
}

export function createDashboardPayloadFromAoi(
  aoi: AoiSearchResult
): DashboardCreateRequest {
  return aoiToDashboardCreateRequest(aoi);
}

// The PATCH response comes back without insight expansion, so callers must
// not write it into the detail cache — invalidate and refetch instead.
export async function renameDashboard(
  dashboardId: string,
  name: string
): Promise<void> {
  await readJson<unknown>(`/api/dashboards/${dashboardId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

// Subscribes one dashboard to a dataset's notification emails (integrated
// alerts unless told otherwise), or unsubscribes it (owner only). The body is
// the desired state, so no channels unsubscribes. The backend answers 409 when
// email is asked for on a dashboard with no widget for that dataset. The
// response (the updated dashboard) is ignored: the shared optimistic mutation
// refetches on settle anyway.
export async function setEmailSubscription(
  dashboardId: string,
  enabled: boolean,
  dataset: SubscriptionDataset = "integrated_alerts"
): Promise<void> {
  await readJson<unknown>(`/api/dashboards/${dashboardId}/subscriptions`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      datasets: [dataset],
      channels: enabled ? ["email"] : [],
    }),
  });
}

// Turns email off for every dashboard the user has it on, in one request.
// Returns those dashboards per dataset, so `restoreEmailSubscriptions` can
// undo exactly that set.
export async function turnOffAllEmailSubscriptions(): Promise<DatasetDashboardIds> {
  const data = await readJson<unknown>("/api/subscriptions?channel=email", {
    method: "DELETE",
  });
  const { dashboard_ids, datasets } =
    BulkSubscriptionsResponseSchema.parse(data);
  // A backend without Fires lists dashboards only, all for integrated alerts.
  return datasets ?? { integrated_alerts: dashboard_ids };
}

// Turns email back on for the listed dashboards of each dataset in one
// request. `skipped` are the ones the backend would not subscribe, e.g. a
// dashboard that lost its alerts widget since.
export async function restoreEmailSubscriptions(
  datasets: DatasetDashboardIds
): Promise<{ subscribed: string[]; skipped: string[] }> {
  const data = await readJson<unknown>("/api/subscriptions", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel: "email", datasets }),
  });
  const { dashboard_ids, skipped } =
    BulkSubscriptionsResponseSchema.parse(data);
  return { subscribed: dashboard_ids, skipped };
}

export async function deleteDashboard(dashboardId: string): Promise<void> {
  // 204 No Content — bypass readJson, which would choke on the empty body.
  const res = await apiFetch(`/api/dashboards/${dashboardId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const error = new Error(`Failed to delete dashboard: ${res.statusText}`);
    (error as Error & { status?: number }).status = res.status;
    throw error;
  }
}

export interface WidgetUpdate {
  position?: number;
  // Replaced whole by the backend (not merged) — always send the full config.
  config?: Record<string, unknown>;
  /**
   * Three-valued, and the distinction is load-bearing: a section id moves the
   * widget into that section, an explicit `null` moves it back to the
   * ungrouped top level, and omitting the key leaves the grouping alone.
   * `JSON.stringify` drops `undefined` keys, so the omitted case must be
   * spelled by leaving the property out (or setting it `undefined`) — never
   * by sending `null`, which would silently ungroup the widget.
   *
   * A move without a `position` appends the widget to the end of its new
   * container.
   */
  section_id?: string | null;
}

// The PATCH response is the dashboard without insight expansion — callers
// invalidate and refetch the detail endpoint to render, so it is ignored.
export async function updateWidget(
  dashboardId: string,
  widgetId: string,
  patch: WidgetUpdate
): Promise<void> {
  await readJson<unknown>(
    `/api/dashboards/${dashboardId}/widgets/${widgetId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
}

// Adds an empty section, appended after the last one (the "Create new
// section" suggested module). The response is the dashboard without insight
// expansion, so it is returned for its section list only — callers refetch
// the detail to render.
export async function addSection(
  dashboardId: string,
  title: string
): Promise<Dashboard> {
  const data = await readJson<unknown>(
    `/api/dashboards/${dashboardId}/sections`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }
  );
  return DashboardResponseSchema.parse(data);
}

// Builds a new section from an analysis template, for the dashboard's first
// area. Synchronous and slow (tens of seconds: an analytics pull, an imagery
// search and a model call). `args` the caller leaves out get the template's
// defaults. 422 is bad args or a dashboard with no area, 502 a required
// widget that failed (nothing is written).
export async function applyAnalysisTemplate(
  dashboardId: string,
  template: string,
  args: Record<string, unknown> = {}
): Promise<SectionFromTemplateResponse> {
  const data = await readJson<unknown>(
    `/api/dashboards/${dashboardId}/sections/from-template`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template, args }),
    }
  );
  return SectionFromTemplateResponseSchema.parse(data);
}

// Reorders (the section drag) or retitles a section. The backend accepts a
// description too, which has no caller yet. The response is the dashboard
// without insight expansion, so it is ignored — callers update the cache
// optimistically and refetch.
export async function updateSection(
  dashboardId: string,
  sectionId: string,
  patch: { position?: number; title?: string }
): Promise<void> {
  await readJson<unknown>(
    `/api/dashboards/${dashboardId}/sections/${sectionId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
}

// Adds a persisted insight to a dashboard (the chat-side "Add to dashboard"
// toggle). Adding an insight that is already on the dashboard fails with 409
// (the error carries `status`), and the response is the dashboard without
// insight expansion — callers invalidate and refetch.
export async function addInsightWidget(
  dashboardId: string,
  insightId: string,
  config?: Record<string, unknown>
): Promise<void> {
  await readJson<unknown>(`/api/dashboards/${dashboardId}/widgets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      widget_type: "insight",
      insight_id: insightId,
      // A chart subset (config.chartIds) rides along when the pane adds a single
      // chart; omitted for a whole-insight add so the widget shows all charts.
      ...(config ? { config } : {}),
    }),
  });
}

// Adds a blank note (the "Text block" suggested module) — an empty
// `widget_type: "text"` widget the owner fills in afterwards via
// DashboardTextWidgetCard's pencil. Mirrors addInsightWidget: the backend
// assigns id/position, so callers refetch rather than read the response.
// The backend's `validate_text_config` requires `config.text` to be a
// string (any string, including empty) — an empty string still renders as
// a blank note client-side (`widgetText` treats a blank string as "no text").
// The owner writes it, so its source is "user": no AI-assisted caption.
export async function addTextWidget(dashboardId: string): Promise<void> {
  await readJson<unknown>(`/api/dashboards/${dashboardId}/widgets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      widget_type: "text",
      config: { text: "", source: "user" },
    }),
  });
}

// Deletes a section. With `deleteWidgets` its widgets go too; without, they
// fall back to the ungrouped top level. Either way the insights the widgets
// referenced are left intact.
export async function deleteSection(
  dashboardId: string,
  sectionId: string,
  deleteWidgets: boolean
): Promise<void> {
  // 204 No Content — bypass readJson, which would choke on the empty body.
  const res = await apiFetch(
    `/api/dashboards/${dashboardId}/sections/${sectionId}?delete_widgets=${deleteWidgets}`,
    { method: "DELETE" }
  );
  if (!res.ok) {
    const error = new Error(`Failed to delete section: ${res.statusText}`);
    (error as Error & { status?: number }).status = res.status;
    throw error;
  }
}

export async function deleteWidget(
  dashboardId: string,
  widgetId: string
): Promise<void> {
  // 204 No Content — bypass readJson, which would choke on the empty body.
  const res = await apiFetch(
    `/api/dashboards/${dashboardId}/widgets/${widgetId}`,
    { method: "DELETE" }
  );
  if (!res.ok) {
    const error = new Error(`Failed to remove widget: ${res.statusText}`);
    (error as Error & { status?: number }).status = res.status;
    throw error;
  }
}
