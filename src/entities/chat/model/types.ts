import type { BlogArticle } from "@/app/schemas/api/blogs/get";
import type { AOISelection } from "@/src/entities/aoi";
import type { DatasetInfo, SuggestedDataset } from "@/src/entities/dataset";
import type { CodeActPart, InsightWidget } from "@/src/entities/insight";
import type { BoundaryLayerInfo, ImageryInfo } from "@/src/entities/map";

// A read-only snapshot of the context at the moment a user message was sent:
// the area(s), dataset(s) and date range that were active. Rendered as static
// chips under the user message (no add/remove interaction). This is the *full*
// active context at send time — not the deduplicated `ui_context` delta.
export interface MessageContext {
  areas?: string[];
  datasets?: string[];
  daterange?: { start_date: string; end_date: string };
}

// Type for storing tool execution data
export interface ToolStepData {
  name: string;
  /** Set when the tool result was error-classified (recoverable failure or
   * agent guidance) so the reasoning timeline can mark the step. */
  status?: "error";
  content?: string;
  dataset?: object;
  insights?: object[];
  charts_data?: object[];
  codeact_parts?: CodeActPart[];
  source_urls?: string[];
  cited_articles?: BlogArticle[];
  aoi?: object;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  type:
    | "user"
    | "assistant"
    | "system"
    | "widget"
    | "area-card"
    | "dashboard-card"
    | "error"
    | "warning"
    | "nudge"
    | "analyse-nudge"
    | "view-analysis-nudge"
    | "create-dashboard-nudge"
    | "profile-prompt"
    | "profile-nudge"
    | "stopped";
  message: string;
  timestamp: string;
  widgets?: InsightWidget[]; // For widget messages
  aoiSelection?: AOISelection; // For area-card messages
  dashboardId?: string; // For dashboard-card messages
  dashboardName?: string; // For dashboard-card messages; absent on threads that predate the backend streaming it
  nudge?: Nudge; // For nudge messages
  analyseSuggestion?: AnalyseSuggestion; // For analyse-nudge messages
  context?: MessageContext; // Read-only context snapshot for user messages
  viewAnalysisSuggestion?: ViewAnalysisSuggestion; // For view-analysis-nudge messages
  createDashboardSuggestion?: CreateDashboardSuggestion; // For create-dashboard-nudge messages
  // A client-only UI message (e.g. the front door's profile-prompt card): not
  // part of the conversation, so it is never "last" for the footer, it is
  // dropped when the next question is sent, and threads never replay it.
  transient?: true;
  traceId?: string;
  toolSteps?: ToolStepData[]; // For user messages - reasoning steps taken to respond
  reasoningDuration?: number; // Duration in seconds for reasoning to complete
  suppressFooter?: boolean; // Non-terminal segment of a [Chart uuid] split — no footer, tight spacing
}

export interface ChatPrompt {
  query: string;
  query_type: string;
  thread_id: string;
  ff?: string;
}
// A slot sent as null clears that selection on the backend: the map no
// longer shows it.
export interface UiContext {
  aoi_selected?: null | {
    aoi: {
      name: string;
      display_name?: string;
      gadm_id?: string;
      src_id?: string;
      subtype?: string;
      source?: string;
    };
    aoi_name: string;
    subtype?: string;
  };
  dataset_selected?: null | {
    // For a multi-layer dataset, `dataset.selected_layer` names the layer
    // visible on the map (e.g. LGMS's agriculture), so the agent narrates it.
    dataset: DatasetInfo;
  };
  daterange_selected?: null | {
    start_date: string;
    end_date: string;
  };
}

export interface ChatAPIRequest {
  query: string;
  query_type: string;
  thread_id: string;
  ui_context?: UiContext;
  ff?: string;
}

// Simplified message that our API sends to the client
export interface StreamMessage {
  type: "text" | "tool" | "other" | "error" | "human";
  text?: string;
  tool?: Record<string, unknown>;
  name?: string;
  content?: string;
  dataset?: object;
  nudge?: Nudge;
  aoi?: object;
  aoi_selection?: AOISelection;
  imagery?: ImageryInfo;
  boundary_layer?: BoundaryLayerInfo;
  insights?: object[];
  charts_data?: object[];
  codeact_parts?: CodeActPart[];
  source_urls?: string[];
  cited_articles?: BlogArticle[];
  insight_count?: number;
  // Persisted insight UUID riding on generate_insights (and recall/restyle)
  // state updates — the handle for adding the analysis to a dashboard.
  insight_id?: string;
  // What that insight was computed from, as the backend sends it. `unknown`
  // so only `toAnalysisInputs` can read it.
  analysis_inputs?: unknown;
  // Names of the tools an AI message is about to call. The agent announces a
  // tool call before its result streams back, so this is the earliest signal
  // that e.g. an insight is being generated.
  tool_calls?: string[];
  timestamp: string;
  start_date?: string;
  end_date?: string;
  trace_id?: string;
  // Backend write signal carried in a tool message's response_metadata
  // (e.g. "dashboard_updated" after create_dashboard / add_to_dashboard) —
  // tells the client to refetch the named resource.
  msg_type?: string;
  dashboard_id?: string;
  dashboard_name?: string;
}

// Payload of an analyse-nudge message: a snapshot of the area + dataset the
// CTA was created for, taken at injection time so the card stays stable even
// if the live context changes afterwards.
export interface AnalyseSuggestion {
  areaName: string;
  datasetId: number;
  datasetName: string;
  // Set once the user clicks Analyse: accepted nudges persist in the thread
  // as a record of the run, while pending ones are replaced by new selections.
  accepted?: boolean;
}

// Payload of a view-analysis-nudge message: a snapshot of the area, dataset and
// date window the direct analysis should run against, taken at injection time so
// the card stays stable even if the live selection/context changes afterwards.
// The `area` shape mirrors the analysis feature's AreaSelection structurally
// (inlined here to avoid an app→feature import).
export interface ViewAnalysisSuggestion {
  area: {
    name: string;
    source: string;
    srcId?: string;
    subtype?: string;
  };
  datasetId: number;
  datasetName: string;
  /** ISO date string "yyyy-MM-dd" */
  startDate: string;
  /** ISO date string "yyyy-MM-dd" */
  endDate: string;
  // Set once the user clicks View Analysis: accepted nudges persist in the
  // thread as a record of the run, while pending ones are replaced by new ones.
  accepted?: boolean;
}

// Payload of a create-dashboard-nudge message: the AOI identity snapshotted at
// injection time, plus the analysis inputs used to seed the new dashboard.
//
// No `accepted` flag, unlike its analyse/view-analysis siblings: once the
// dashboard exists the card relabels itself to "Open …" off the dashboards
// query, so acceptance is derivable rather than stored.
export interface CreateDashboardSuggestion {
  areaName: string;
  // POST /api/dashboards requires all three, so the nudge is only surfaced
  // when the clicked feature resolved an id and a subtype.
  source: string;
  srcId: string;
  subtype: string;
  // The active dataset and window, used to attach a first insight to the new
  // dashboard. Optional because the AOI menu can create without a dataset —
  // that dashboard opens as an empty grid (PZB-1119).
  datasetId?: number;
  datasetName?: string;
  /** ISO date string "yyyy-MM-dd" */
  startDate?: string;
  /** ISO date string "yyyy-MM-dd" */
  endDate?: string;
}

// A question the agent asks the user, rendered as a row of clickable options
// under the accompanying assistant message. Clicking an option submits that
// exact string as the user's next chat message ("human_input") — there is no
// separate resolve endpoint.
export interface Nudge {
  // Free-form label, not an enum. Known values: "dataset_choice",
  // "aoi_choice", "dashboard_choice", "insight_choice" — plus arbitrary
  // ad-hoc values from send_nudge ("confirm", "clarify", …). Unknown types
  // render as plain option buttons.
  type: string;
  // Each string is BOTH the button label AND the exact text resubmitted as
  // the user's next chat message on click.
  options: string[];
  // Optional structured payloads, same order/length as options. Only present
  // for dataset_choice (SuggestedDataset entries) and aoi_choice (resolved
  // AOI entries). Never assume alignment with options — validate per entry.
  data?: Array<Record<string, unknown>>;
}

// LangChain content structure (for internal API use)
export interface LangChainContent {
  text?: string;
  [key: string]: unknown; // Allow other properties
}

export interface LangChainResponse {
  node: string;
  timestamp: string;
  update: string;
}

// LangChain-based API response structure (for internal API use)
export interface LangChainUpdate {
  dataset: object;
  nudge?: Nudge;
  // Legacy state field replaced by `nudge` (wri/project-zeno#770). Kept
  // because threads created before the migration permanently contain
  // suggested_datasets in their stored stream lines, which fetchThread
  // replays — see the parser fallback in parse-stream-message.ts.
  suggested_datasets?: (SuggestedDataset & { recommended?: boolean })[];
  aoi?: object;
  aoi_selection?: AOISelection;
  imagery?: ImageryInfo;
  boundary_layer?: BoundaryLayerInfo;
  start_date?: string;
  end_date?: string;
  insights: object[];
  charts_data: object[];
  insight_id?: string;
  // Rides on generate_insights next to insight_id; absent before the backend
  // records it. `unknown`: only `toAnalysisInputs` reads it.
  analysis_inputs?: unknown;
  // Optional provenance fields emitted by tools
  codeact_parts?: CodeActPart[];
  source_urls?: string[];
  cited_articles?: BlogArticle[];
  insight_count: number;
  messages: [
    {
      lc: number;
      type: string;
      id: string[];
      kwargs: {
        content: LangChainContent | unknown;
        response_metadata: Record<string, unknown>;
        type: string;
        id: string;
        usage_metadata: Record<string, unknown>;
        tool_calls: unknown[];
        invalid_tool_calls: unknown[];
        name?: string;
        status?: string; // For tool error detection
      };
    },
  ];
}

export type QueryType = "query" | "human_input";
