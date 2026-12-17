import { englishText, messageText, type Message } from "@/src/shared/lib/i18n";

import type { InsightWidget } from "../model/insight-widget";

interface InsightTitleInput {
  datasetName: string;
  /** The analysed area's name, e.g. "Para". */
  location: string;
}

/** A curated insight's title, "{dataset} in {location}", still to be worded. */
export const insightTitleMessage = ({
  datasetName,
  location,
}: InsightTitleInput): Message => ({
  key: "analysis.title.datasetInLocation",
  values: { dataset: datasetName, location },
});

/** `insightTitleMessage` in English. */
export const generateInsightTitle = (input: InsightTitleInput): string =>
  englishText(insightTitleMessage(input));

/** The title to show for a widget, in the language on show where it has one. */
export const insightTitle = (
  widget: Pick<InsightWidget, "title" | "titleMessage">
): string =>
  widget.titleMessage ? messageText(widget.titleMessage) : widget.title;
