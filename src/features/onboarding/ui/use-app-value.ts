import { useSyncExternalStore } from "react";

import { subscribeToApp } from "../api/app-adapter";

/**
 * Reads app state through a getter from `app-adapter` and re-renders when
 * the value changes (see `subscribeToApp` for the stores it follows). `read`
 * must return a primitive (compared by value).
 */
export function useAppValue<T extends boolean | number | string>(
  read: () => T
): T {
  return useSyncExternalStore(subscribeToApp, read, read);
}
