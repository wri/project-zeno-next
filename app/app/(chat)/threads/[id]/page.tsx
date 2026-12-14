import { useParams } from "@/src/shared/lib/router";
import { useEffect, useMemo } from "react";
import useChatStore from "@/app/store/chatStore";
import {
  addDefaultLayerIfEmpty,
  useDefaultDatasetId,
} from "@/app/hooks/useDefaultMapLayer";

export default function SingleThread() {
  const id = useParams<{ id: string }>()?.id;
  const {
    reset: resetChatStore,
    fetchThread,
    currentThreadId,
  } = useChatStore();
  const defaultDatasetId = useDefaultDatasetId();

  // This check should only happen on mount. When coming from a thread started
  // at the root page the state should be preserved.
  const comingFromNewThread = useMemo(
    () => id === currentThreadId,
    [id, currentThreadId]
  );

  useEffect(() => {
    if (!comingFromNewThread) {
      // Loading a thread fills the chat only: the map stays as it is. A
      // reload or a cold link starts from the default map.
      resetChatStore();
      addDefaultLayerIfEmpty(defaultDatasetId);
    }
  }, [comingFromNewThread, resetChatStore, defaultDatasetId]);

  useEffect(() => {
    if (id && currentThreadId !== id) {
      const abortController = new AbortController();
      fetchThread(id as string, abortController);

      return () => {
        // Cleanup function to abort the fetch if the component unmounts.
        // This happens during development because of React Strict Mode.
        abortController.abort();
      };
    }
  }, [currentThreadId, id, fetchThread]);

  return null; // The layout handles the UI
}
