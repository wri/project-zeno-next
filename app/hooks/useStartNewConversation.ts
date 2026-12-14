import { useCallback } from "react";

import { usePathname, useRouter } from "@/src/shared/lib/router";
import useChatStore from "@/app/store/chatStore";
import { newConversationTarget } from "@/app/utils/threadNavigation";

/**
 * Starts a new conversation from wherever the chat is. Only the conversation
 * resets: the map stays as it is on every surface. On the map it navigates
 * to `/app`, whose new-thread page resets the chat store on mount. A
 * dashboard detail page hosts its own chat panel and its URL doesn't carry
 * the conversation (ADR-003), so there the chat store is reset in place
 * instead of navigating away from the page the user is working on.
 */
export function useStartNewConversation(): () => void {
  const pathname = usePathname();
  const router = useRouter();

  return useCallback(() => {
    const target = newConversationTarget(pathname);
    if (target.kind === "reset-in-place") {
      useChatStore.getState().reset();
    } else {
      router.push(target.href);
    }
  }, [pathname, router]);
}
