import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/src/shared/lib/router";
import useChatStore from "@/app/store/chatStore";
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

  useEffect(() => {
    // A new conversation keeps the map, even an emptied one. The default
    // layer is added once per page load, by useMapUrlState.
    resetChatStore();
  }, [resetChatStore]);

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
