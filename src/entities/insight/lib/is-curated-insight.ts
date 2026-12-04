import type { CodeActPart, InsightWidget } from "@/src/entities/insight";
import type { InsightVerification } from "../model/insight-record";

/**
 * The well-formed provenance parts of an insight's raw `codeact_parts`; `[]`
 * when the value is absent, null, not an array, or holds only malformed
 * entries. Tolerant on purpose: provenance is display-only, so a bad entry is
 * dropped rather than failing the insight.
 */
export function codeActParts(raw: unknown): CodeActPart[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (part): part is CodeActPart =>
      typeof part === "object" &&
      part !== null &&
      typeof (part as CodeActPart).type === "string" &&
      typeof (part as CodeActPart).content === "string"
  );
}

/**
 * Whether an insight is curated (a deterministic, LLM-free analysis) rather
 * than AI-generated. The backend has no explicit flag: a CodeAct chart records
 * its provenance, while a curated chart (`POST /api/analyze`, or the curated
 * route of `generate_insights`) has `codeact_parts: []`, so "no well-formed
 * provenance" is the shared rule. Every surface that labels an insight
 * (workspace caption, dashboard module, Analyses pane) must classify through
 * here so they can never disagree.
 */
export function isCuratedInsight(codeactParts: unknown): boolean {
  return codeActParts(codeactParts).length === 0;
}

/**
 * Whether a widget is curated. An explicit `curated` flag wins; a widget with
 * no provenance (`generation`) came from the direct, curated flow.
 */
export function isCuratedWidget(
  widget: Pick<InsightWidget, "curated" | "generation">
): boolean {
  return widget.curated ?? !widget.generation;
}

/**
 * The verification badge for a widget's card. Read it per widget: one chat
 * can hold both curated and AI-assisted charts.
 */
export function widgetVerification(
  widget: Pick<InsightWidget, "curated" | "generation">
): InsightVerification {
  return isCuratedWidget(widget) ? "verified" : "ai-generated";
}
