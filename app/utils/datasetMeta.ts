import type { DatasetInfo } from "@/src/entities/dataset";

/** A dataset's facts, in the order the info modal's facts row reads them. */
export const DATASET_FACTS = [
  { field: "resolution", label: "Resolution" },
  { field: "cadence", label: "Updated" },
  { field: "geographic_coverage", label: "Coverage" },
  { field: "provider", label: "Provider" },
] as const;

/**
 * The facts that summarise a dataset under its name (and that search
 * matches): all but the resolution.
 */
export const DATASET_META_FIELDS = [
  "cadence",
  "geographic_coverage",
  "provider",
] as const;

/** One-line dataset summary shown under its name: "annual · global · UMD". */
export function datasetMeta(
  d: Pick<DatasetInfo, (typeof DATASET_META_FIELDS)[number]>
): string | undefined {
  return (
    DATASET_META_FIELDS.map((f) => d[f])
      .filter(Boolean)
      .join(" · ") || undefined
  );
}
