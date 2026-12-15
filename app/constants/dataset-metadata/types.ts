import type { DatasetCardConfig } from "@/app/constants/datasets";

export type DatasetMetadata = Pick<
  DatasetCardConfig,
  "summary" | "description" | "methodology" | "cautions" | "citation"
>;
