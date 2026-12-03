import { QueryCache, QueryClient } from "@tanstack/react-query";

const loadErrorHandlers = new Map<string, (error: Error) => void>();

/**
 * Show a toast when a query whose key starts with `queryKey0` fails. Slices
 * above shared call this at module load, so the client imports none of them.
 */
export function registerQueryErrorHandler(
  queryKey0: string,
  handler: (error: Error) => void
): void {
  loadErrorHandlers.set(queryKey0, handler);
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // Here, not in the hooks, so a failed load shows one toast however many
    // components read it.
    onError: (error, query) => {
      loadErrorHandlers.get(String(query.queryKey[0]))?.(error);
    },
  }),
});
