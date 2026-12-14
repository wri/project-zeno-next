import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/src/shared/lib/router";
import useChatStore from "@/app/store/chatStore";
import {
  addDefaultLayerIfEmpty,
  useDefaultDatasetId,
} from "@/app/hooks/useDefaultMapLayer";
import { firstMessageRedirectPath } from "@/app/utils/threadNavigation";

export default function NewThread() {
  const {
    reset: resetChatStore,
    sendMessage,
    currentThreadId,
  } = useChatStore();
  const searchParams = useSearchParams();
  const [hasMounted, setHasMounted] = useState(false);
  const router = useRouter();
  const defaultDatasetId = useDefaultDatasetId();

  useEffect(() => {
    // A new conversation keeps the map. Only an empty map (a first visit or
    // a reload) gets the default layer.
    resetChatStore();
    addDefaultLayerIfEmpty(defaultDatasetId);
  }, [resetChatStore, defaultDatasetId]);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const submitPrompt = useCallback(
    async (prompt: string) => {
      const result = await sendMessage(prompt);
      if (result.isNew) {
        const redirect = firstMessageRedirectPath(
          window.location.pathname,
          result.id,
          window.location.search
        );
        if (redirect) router.replace(redirect);
      }
    },
    [sendMessage, router]
  );

  useEffect(() => {
    if (!hasMounted || !searchParams) return;
    const prompt = searchParams.get("prompt");
    if (prompt && !currentThreadId) {
      submitPrompt(prompt);
    }
  }, [hasMounted, submitPrompt, searchParams, currentThreadId]);

  return null;
}
