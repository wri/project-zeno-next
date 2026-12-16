import { apiFetch } from "@/src/shared/api/api-client";
import type {
  AnalysisGateway,
  JobRef,
  JobResource,
  PollOutcome,
} from "../model/analysis-gateway";
import type { AnalysisSelection } from "../model/analysis-selection";
import type { AnalysisResult } from "../model/analysis-result";
import { chartId, toAnalysisInputs, type Chart } from "@/src/entities/insight";
import type { DivergentColors } from "@/app/types/chartColors";
import { AnalysisError } from "../model/analysis-error";

// ── Raw API shapes (anti-corruption layer — never leave this file) ─────────────

interface RawJobResource {
  id: string;
  resource_url: string;
  status: string;
}

interface RawJobResponse {
  id: string;
  status: "pending" | "running" | "completed" | "failed";
  resources: RawJobResource[];
}

interface RawChart {
  /** Backend chart UUID; older payloads may omit it. */
  id?: string;
  title: string;
  chart_type: string;
  x_axis: string;
  y_axis: string;
  color_field?: string;
  stack_field?: string;
  group_field?: string;
  series_fields?: string[];
  chart_data: Record<string, unknown>[];
  color_map?: Record<string, string>;
  series_color?: string | null;
  divergent_colors?: DivergentColors | null;
}

interface RawInsightResponse {
  id: string;
  created_at: string;
  charts: RawChart[];
  /** Absent from a backend that predates it. Only `toAnalysisInputs` reads it. */
  analysis_inputs?: unknown;
}

// ── Adapter ───────────────────────────────────────────────────────────────────

type FetchFn = typeof apiFetch;

/** Fallback when the backend omits the retry guidance. */
const DEFAULT_RETRY_AFTER_SECS = 5;

/**
 * Driven adapter that implements `AnalysisGateway` over the REST backend.
 * The only place in the codebase that knows status codes, headers, and the
 * backend's snake_case field names (ADR 0003).
 *
 * `fetch` is injected so the adapter is testable without module mocking or a
 * live network.
 */
export class RestAnalysisGateway implements AnalysisGateway {
  constructor(private readonly fetch: FetchFn = apiFetch) {}

  async submit(
    selection: AnalysisSelection,
    signal?: AbortSignal
  ): Promise<JobRef> {
    const response = await this.fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        aois: [
          {
            source: selection.area.source,
            src_id: selection.area.srcId,
            subtype: selection.area.subtype,
          },
        ],
        dataset_id: selection.dataset.id,
        start_date: selection.startDate,
        end_date: selection.endDate,
        context_layer: selection.contextLayer,
        canopy_cover: selection.canopyCover,
        thread_id: selection.threadId,
      }),
      signal,
    });

    if (!response.ok) {
      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }
      console.error("[RestAnalysisGateway] submit failed", {
        url: response.url,
        method: "POST",
        status: response.status,
        statusText: response.statusText,
        body: responseBody,
        selection,
      });
      throw new AnalysisError(
        "Unable to start the analysis. Please try again.",
        {
          status: response.status,
          url: response.url,
          method: "POST",
        }
      );
    }

    const body = (await response.json()) as { id: string };
    return { id: body.id };
  }

  async poll(jobId: string, signal?: AbortSignal): Promise<PollOutcome> {
    const response = await this.fetch(`/api/jobs/${jobId}`, { signal });

    if (!response.ok) {
      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }
      console.error("[RestAnalysisGateway] poll failed", {
        url: response.url,
        method: "GET",
        status: response.status,
        statusText: response.statusText,
        jobId,
        body: responseBody,
      });
      throw new AnalysisError(
        "Unable to check analysis progress. Please try again.",
        {
          status: response.status,
          url: response.url,
          method: "GET",
        }
      );
    }

    const body = (await response.json()) as RawJobResponse;

    if (body.status === "completed") {
      return {
        status: "completed",
        resources: body.resources.map(
          (r): JobResource => ({
            id: r.id,
            resourceUrl: r.resource_url,
            status: r.status,
          })
        ),
      };
    }

    // Terminal failure: no Retry-After is sent and `resources` stays empty.
    if (body.status === "failed") {
      return { status: "failed" };
    }

    const retryAfterRaw = response.headers.get("Retry-After");
    const parsed = retryAfterRaw
      ? parseInt(retryAfterRaw, 10)
      : DEFAULT_RETRY_AFTER_SECS;
    const retryAfterSecs = parsed > 0 ? parsed : 1;

    return { status: body.status, retryAfterSecs };
  }

  async fetchResult(
    resourceUrl: string,
    signal?: AbortSignal
  ): Promise<AnalysisResult> {
    const response = await this.fetch(resourceUrl, { signal });

    if (!response.ok) {
      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }
      console.error("[RestAnalysisGateway] fetchResult failed", {
        url: response.url,
        method: "GET",
        status: response.status,
        statusText: response.statusText,
        resourceUrl,
        body: responseBody,
      });
      throw new AnalysisError(
        "Unable to retrieve analysis results. Please try again.",
        {
          status: response.status,
          url: response.url,
          method: "GET",
        }
      );
    }

    const body = (await response.json()) as RawInsightResponse;

    return {
      id: body.id,
      createdAt: body.created_at,
      analysisInputs: toAnalysisInputs(body.analysis_inputs, body.id),
      charts: body.charts.map(
        (c, i): Chart => ({
          // Not `c.id`: the id generate_insights streams (see `chartId`).
          id: chartId(body.id, i),
          position: i,
          title: c.title,
          type: c.chart_type,
          xAxis: c.x_axis,
          // Omitted entirely on some charts (the LGMS roll-ups), not just "".
          yAxis: c.y_axis ?? "",
          colorField: c.color_field ?? "",
          stackField: c.stack_field ?? "",
          groupField: c.group_field ?? "",
          seriesFields: c.series_fields ?? [],
          data: c.chart_data,
          colorMap: c.color_map,
          seriesColor: c.series_color,
          divergentColors: c.divergent_colors,
        })
      ),
    };
  }
}
