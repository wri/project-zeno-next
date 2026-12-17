import type { Message } from "@/src/shared/lib/i18n";

import type { AnalysisInputs } from "./analysis-inputs";
import type { ChartColorFields } from "./chart-colors";

// Widget types for insights. Extends ChartColorFields with the backend color
// registry's resolution for this chart (absent for pre-migration insights).
/** A row of a chart's data as its table shows it. */
export type TableRow = Record<string, string | number | boolean>;

export interface InsightWidget extends ChartColorFields {
  /**
   * Stable widget identity: React keys, view-store keys (net-flux/tree),
   * sibling grouping (net-flux/order-insights), dashboard widget CRUD. NOT
   * used to resolve `[Chart <id>]` chat markers — those are matched
   * positionally by array index (see `insight-chat-messages.ts`); the
   * marker's own id text is discarded.
   */
  id?: string;
  /**
   * The chart's own title as the backend sent it, preserved when `title` is
   * overwritten with a "{dataset} in {location}" display title. Charts of one
   * analysis all share that display title, so anything naming an individual
   * chart (the net-flux DETAIL pill, its header subtitle) reads this instead.
   */
  backendTitle?: string;
  type:
    | "line"
    | "bar"
    | "table"
    | "dataset-card"
    | "imagery-card"
    | "pie"
    | "stacked-bar"
    | "grouped-bar"
    | "area"
    | "scatter"
    | "stacked-bar-with-line"
    | "hierarchical-bar";
  /** English when the app words it, so exports and analytics compare. */
  title: string;
  /**
   * The title as a message, when the app words it and not the backend or the
   * AI. `insightTitle` shows it in the language on show.
   */
  titleMessage?: Message;
  description: string;
  data: unknown;
  xAxis: string;
  yAxis: string;
  seriesFields?: string[];
  // Column rendered as a Line overlay on top of the stacked bars — only
  // meaningful for type "stacked-bar-with-line" (e.g. a net-flux line over
  // emissions/removals stacks). Excluded from the stack itself.
  lineField?: string;
  datasetName?: string;
  generation?: InsightGeneration; // Optional provenance for how the widget was generated
  // Whether this insight is curated/verified rather than AI-generated. Read it
  // through `isCuratedWidget` / `widgetVerification`, which apply the fallback
  // when it is undefined.
  curated?: boolean;
  // What the analysis was computed from, as the backend recorded it. Set on
  // every analysis widget (the "What was analyzed" toggle); undefined on
  // widgets that are not analyses, such as dataset cards.
  analysisInputs?: AnalysisInputs;
  // Persisted insight UUID. All charts of one analysis share it; it is the
  // handle for REST widget adds (POST /api/dashboards/:id/widgets) and the id
  // the agent loads the insight by (view_context). generate_insights streams
  // it; `chartsToWidgets` stamps it for direct analyses and stored insights.
  insightId?: string;
  // This chart's 0-based position among its insight's charts (backend
  // `position`), so the agent can tell which chart of an analysis is on
  // screen.
  chartPosition?: number;
}

// Raw insight data from API (before conversion to InsightWidget)
export interface RawInsightData {
  type: string;
  title: string;
  description: string;
  data: unknown;
}

export type CodeActPartType = "text_output" | "code_block" | "execution_output";

export interface CodeActPart {
  type: CodeActPartType;
  content: string; // base64 encoded
}

// Step-wise provenance attached to an insight/tool result
export interface InsightGeneration {
  codeact_parts?: CodeActPart[];
  source_urls?: string[]; // optional sources used
}
