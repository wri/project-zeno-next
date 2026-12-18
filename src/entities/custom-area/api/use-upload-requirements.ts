import { useQuery } from "@tanstack/react-query";

import { fetchUploadRequirements } from "./fetch-upload-requirements";

export const UPLOAD_REQUIREMENTS_QUERY_KEY = ["uploadRequirements"] as const;

/**
 * The upload rules, cached for the hour the backend allows. Pass
 * `enabled: false` to hold off fetching until they are needed. A failure is
 * retried once, so the dialog's error and Try again show within a second or
 * so rather than after the app's default three retries.
 */
export function useUploadRequirements(enabled = true) {
  return useQuery({
    queryKey: UPLOAD_REQUIREMENTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchUploadRequirements(signal),
    staleTime: 60 * 60 * 1000,
    retry: 1,
    enabled,
  });
}
