import { z } from "zod";
import { apiFetch } from "@/src/shared/api/api-client";
import { pickChartColors } from "@/app/utils/pickChartColors";
import {
  chartId,
  isCuratedInsight,
  toAnalysisInputs,
  type Chart,
  type InsightRecord,
} from "@/src/entities/insight";
import type { InsightQuery, InsightsGateway } from "../model/insights-gateway";

// ── Raw API shapes (anti-corruption layer — never leave this file) ─────────────
// Tolerant by design: chart fields default so a sparse row still parses; only a
// missing/!string `id` drops the row (it's unrenderable without one).

const RawChartSchema = z.object({
  title: z.string().default(""),
  chart_type: z.string().default("bar"),
  x_axis: z.string().default(""),
  y_axis: z.string().default(""),
  color_field: z.string().default(""),
  stack_field: z.string().default(""),
  group_field: z.string().default(""),
  series_fields: z.array(z.string()).default([]),
  chart_data: z.array(z.record(z.string(), z.unknown())).default([]),
  dataset_id: z.number().nullable().optional(),
  color_map: z.record(z.string(), z.string()).nullable().optional(),
  series_color: z.string().nullable().optional(),
  divergent_colors: z
    .object({ positive: z.string(), negative: z.string() })
    .nullable()
    .optional(),
});

// Mirrors the backend `InsightResponse`. Only `id` is required; the rest default
// so a sparse row still parses. Unknown keys (user_id, thread_id, is_public,
// follow_up_suggestions, statistics_ids) are ignored by Zod. `codeact_parts`
// is read only to classify the insight (see `isCuratedInsight`), so its
// entries stay opaque here. `analysis_inputs` is display-only and validated by
// its own parser, so a bad one never drops the row.
const RawInsightSchema = z.object({
  id: z.string(),
  insight_text: z.string().default(""),
  created_at: z.string().default(""),
  codeact_parts: z.array(z.unknown()).nullable().optional(),
  charts: z.array(RawChartSchema).default([]),
  analysis_inputs: z.unknown().optional(),
});

type RawInsight = z.infer<typeof RawInsightSchema>;

function toInsightRecord(raw: RawInsight): InsightRecord {
  const charts: Chart[] = raw.charts.map((c, i) => ({
    // Not the API's chart uuid: the id generate_insights streams (see
    // `chartId`), or the Analyses pane lists the live copy and the stored copy
    // as two cards.
    id: chartId(raw.id, i),
    position: i,
    title: c.title,
    type: c.chart_type,
    xAxis: c.x_axis,
    yAxis: c.y_axis,
    colorField: c.color_field,
    stackField: c.stack_field,
    groupField: c.group_field,
    seriesFields: c.series_fields,
    data: c.chart_data,
    ...(typeof c.dataset_id === "number" ? { datasetId: c.dataset_id } : {}),
    // The backend's colours, as the live analysis carries them, so a stored
    // chart reopened from the pane keeps them (the alerts tiers' pinks).
    ...pickChartColors({
      colorMap: c.color_map,
      seriesColor: c.series_color,
      divergentColors: c.divergent_colors,
    }),
  }));

  return {
    id: raw.id,
    createdAt: raw.created_at,
    insightText: raw.insight_text,
    // Curated (deterministic) insights carry no CodeAct provenance;
    // CodeAct charts always do. Same rule as the dashboard grid and the workspace.
    verification: isCuratedInsight(raw.codeact_parts)
      ? "verified"
      : "ai-generated",
    charts,
    analysisInputs: toAnalysisInputs(raw.analysis_inputs, raw.id),
  };
}

// ── Adapter ───────────────────────────────────────────────────────────────────

type FetchFn = typeof apiFetch;

/**
 * Driven adapter implementing `InsightsGateway` over `GET /api/insights`.
 * The only place that knows the endpoint, status codes, and snake_case shape.
 * `fetch` is injected so it's testable without a live network.
 */
export class RestInsightsGateway implements InsightsGateway {
  constructor(private readonly fetch: FetchFn = apiFetch) {}

  async list(
    query?: InsightQuery,
    signal?: AbortSignal
  ): Promise<InsightRecord[]> {
    const params = new URLSearchParams();
    if (query?.threadId) params.set("thread_id", query.threadId);
    // aoi_source + aoi_id are only meaningful as a pair — the backend 400s on
    // one without the other, so send them only when both are present.
    if (query?.aoiSource && query?.aoiId) {
      params.set("aoi_source", query.aoiSource);
      params.set("aoi_id", query.aoiId);
    }
    const qs = params.toString();
    const response = await this.fetch(`/api/insights${qs ? `?${qs}` : ""}`, {
      signal,
    });

    // Unauthenticated → empty list (the panel renders a signed-out empty state).
    if (response.status === 401) return [];
    if (!response.ok) {
      throw new Error(`Failed to load insights: ${response.status}`);
    }

    const body: unknown = await response.json();
    const rows = Array.isArray(body) ? body : [];

    // Validate per-row: a malformed row is dropped + logged, never blanks the list.
    const records: InsightRecord[] = [];
    rows.forEach((row, i) => {
      const parsed = RawInsightSchema.safeParse(row);
      if (parsed.success) {
        records.push(toInsightRecord(parsed.data));
      } else {
        console.warn(
          `[RestInsightsGateway] dropped malformed insight row ${i}`,
          parsed.error.issues
        );
      }
    });
    return records;
  }
}
