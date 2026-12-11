import type { InsightWidget } from "../model/insight-widget";

/** Whether the card offers Show working: only a chart made with AI-written code has it. */
export const showsWorking = (widget: Pick<InsightWidget, "generation">) =>
  !!widget.generation;
