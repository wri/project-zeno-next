import { apiFetch } from "@/src/shared/api/api-client";

import {
  UploadRequirementsSchema,
  type UploadRequirements,
} from "../model/upload-requirements";

/** Reads the upload rules the backend enforces. No sign-in needed. */
export async function fetchUploadRequirements(
  signal?: AbortSignal
): Promise<UploadRequirements> {
  const res = await apiFetch("/api/custom_areas/upload/requirements", {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch upload requirements: ${res.status}`);
  }
  return UploadRequirementsSchema.parse(await res.json());
}
