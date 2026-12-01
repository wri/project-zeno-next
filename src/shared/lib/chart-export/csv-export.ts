import { sanitizeFilenameBase, todayStamp } from "./export-chart-image";

/** Download filename for a widget's CSV export: sanitized title + date. */
export function csvFilename(title: string | undefined): string {
  return `${sanitizeFilenameBase(title, "data")}_${todayStamp()}.csv`;
}
